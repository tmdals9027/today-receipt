// supabase/functions/room-sync/index.ts
//
// "찐친 랭킹방" 서버 로직이에요. 2026-07-24부터 한 사람이 여러 방에 동시에 속할 수 있게
// 바뀌었어요(열품타 스타일) — action별로 하는 일:
//  - "list": 내가 지금 속한 방 목록(간단 정보만) 조회
//  - "status": 방 하나(roomId)의 상세(멤버/오늘 순위/댓글) 조회 — 내가 그 방 멤버여야 함
//  - "create": 새 방을 만들고 나를 멤버로 등록 (이름을 직접 정함)
//  - "join": 초대 코드로 기존 방에 들어가기 (이미 있는 다른 방에서는 안 빠지고 "추가로" 들어감)
//  - "leave": 방 하나에서 나가기 (그 방 멤버십만 삭제, 다른 방엔 영향 없음)
//  - "comment": 방 하나(roomId) 안에서 특정 멤버의 오늘 정산에 댓글 달기
//
// 한 사람이 동시에 속할 수 있는 방은 최대 MAX_ROOMS_PER_USER개로 제한해요(무한정 늘어나는
// 것 방지). DB 쪽엔 room_members(room_id, user_id) 조합 유니크 제약이 있어야 해요 — 없으면
// 프로젝트 문서에 같이 준 마이그레이션 SQL을 Supabase SQL Editor에서 먼저 실행해주세요.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { koreaActiveDateKey } from "../_shared/date.ts";
import { resolveUserId, SessionError } from "../_shared/session.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const MAX_ROOMS_PER_USER = 5;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-session-token",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

// 헷갈리는 0/O, 1/I는 빼고 초대 코드를 만들어요.
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function generateCode(len = 6) {
  let s = "";
  for (let i = 0; i < len; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}

// deno-lint-ignore no-explicit-any
async function isBanned(supabase: any, userId: string): Promise<boolean> {
  const { data } = await supabase.from("banned_users").select("user_id").eq("user_id", userId).maybeSingle();
  return !!data;
}

// deno-lint-ignore no-explicit-any
async function myRoomIds(supabase: any, userId: string): Promise<string[]> {
  const { data } = await supabase.from("room_members").select("room_id").eq("user_id", userId);
  // deno-lint-ignore no-explicit-any
  return (data ?? []).map((r: any) => r.room_id);
}

// deno-lint-ignore no-explicit-any
async function buildRoomSummaries(supabase: any, roomIds: string[]) {
  if (roomIds.length === 0) return [];
  const { data: rooms } = await supabase.from("rooms").select("*").in("id", roomIds);
  const { data: allMembers } = await supabase.from("room_members").select("room_id").in("room_id", roomIds);
  const countByRoom = new Map<string, number>();
  // deno-lint-ignore no-explicit-any
  (allMembers ?? []).forEach((m: any) => {
    countByRoom.set(m.room_id, (countByRoom.get(m.room_id) ?? 0) + 1);
  });
  // deno-lint-ignore no-explicit-any
  return (rooms ?? []).map((r: any) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    memberCount: countByRoom.get(r.id) ?? 1,
  }));
}

// requesterUserId: 이 방 정보를 "누가 보고 있는지". 요청자가 차단한 사람 + 이용 제한된 사람은
// 목록에서 빼줘요 (요청자 화면에서만 안 보이는 방식 — 다른 사람 화면엔 영향 없음).
// deno-lint-ignore no-explicit-any
async function buildRoomStatus(supabase: any, roomId: string, requesterUserId: string) {
  const { data: room } = await supabase.from("rooms").select("*").eq("id", roomId).single();
  const { data: allMembers } = await supabase.from("room_members").select("*").eq("room_id", roomId);

  const { data: bannedRows } = await supabase.from("banned_users").select("user_id");
  // deno-lint-ignore no-explicit-any
  const bannedSet = new Set((bannedRows ?? []).map((r: any) => r.user_id));

  const { data: blockedRows } = await supabase
    .from("blocks")
    .select("blocked_user_id")
    .eq("blocker_user_id", requesterUserId);
  // deno-lint-ignore no-explicit-any
  const blockedSet = new Set((blockedRows ?? []).map((r: any) => r.blocked_user_id));

  // deno-lint-ignore no-explicit-any
  const members = (allMembers ?? []).filter(
    (m: any) => m.user_id === requesterUserId || (!bannedSet.has(m.user_id) && !blockedSet.has(m.user_id))
  );

  const todayKey = koreaActiveDateKey();
  // deno-lint-ignore no-explicit-any
  const userIds = members.map((m: any) => m.user_id);
  const { data: receipts } = await supabase
    .from("receipt_history")
    .select("anon_user_id, total, headline, mood_emoji, items")
    .eq("date_key", todayKey)
    .in("anon_user_id", userIds.length ? userIds : ["__none__"]);

  // deno-lint-ignore no-explicit-any
  const receiptByUser = new Map((receipts ?? []).map((r: any) => [r.anon_user_id, r]));

  // 오늘자 댓글도 같이 가져와서 target_user_id별로 묶어요.
  const { data: commentRows } = await supabase
    .from("room_comments")
    .select("id, target_user_id, author_user_id, author_nickname, body, created_at")
    .eq("room_id", roomId)
    .eq("date_key", todayKey)
    .order("created_at", { ascending: true });

  const commentsByUser = new Map<string, unknown[]>();
  // deno-lint-ignore no-explicit-any
  (commentRows ?? []).forEach((c: any) => {
    const list = commentsByUser.get(c.target_user_id) ?? [];
    list.push({
      id: c.id,
      authorUserId: c.author_user_id,
      authorNickname: c.author_nickname,
      body: c.body,
      createdAt: c.created_at,
    });
    commentsByUser.set(c.target_user_id, list);
  });

  // 블러 게이팅: 요청자(requesterUserId)가 오늘 아직 정산을 안 했으면, 다른 멤버들의
  // 금액/헤드라인/기분이모지/항목은 서버에서부터 아예 내려주지 않아요(값 자체를 감춤).
  const requesterSubmittedToday = receiptByUser.has(requesterUserId);

  // deno-lint-ignore no-explicit-any
  const memberList = members.map((m: any) => {
    const r = receiptByUser.get(m.user_id);
    const isRequester = m.user_id === requesterUserId;
    const locked = !isRequester && !requesterSubmittedToday && !!r;
    return {
      userId: m.user_id,
      nickname: m.nickname,
      emoji: m.emoji,
      total: locked ? 0 : r ? r.total : 0,
      headline: locked ? null : r ? r.headline : null,
      moodEmoji: locked ? null : r ? r.mood_emoji : null,
      items: locked ? [] : r ? r.items : [],
      hasReceiptToday: !!r,
      locked,
      comments: locked ? [] : commentsByUser.get(m.user_id) ?? [],
    };
  });

  return {
    room: { id: room.id, code: room.code, name: room.name },
    members: memberList,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { action } = body;
    // 본문의 userId 대신 로그인 토큰으로 확인한 사용자 ID만 써요.
    const userId = await resolveUserId(req, body.userId, {
      secret: Deno.env.get("SESSION_SECRET") ?? "",
      allowLegacy: Deno.env.get("ALLOW_LEGACY_USER_ID") === "true",
    });

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    if (action === "list") {
      const roomIds = await myRoomIds(supabase, userId);
      const rooms = await buildRoomSummaries(supabase, roomIds);
      return json({ rooms });
    }

    if (action === "status") {
      const { roomId } = body;
      if (!roomId || typeof roomId !== "string") {
        return json({ error: "roomId가 필요해요." }, 400);
      }
      const { data: membership } = await supabase
        .from("room_members")
        .select("room_id")
        .eq("user_id", userId)
        .eq("room_id", roomId)
        .maybeSingle();
      if (!membership) {
        return json({ error: "이 방의 멤버가 아니에요." }, 403);
      }
      const status = await buildRoomStatus(supabase, roomId, userId);
      return json(status);
    }

    if (action === "create") {
      const { name, nickname, emoji } = body;
      if (!name || typeof name !== "string" || !name.trim()) {
        return json({ error: "방 이름을 입력해주세요." }, 400);
      }
      if (!nickname || typeof nickname !== "string" || !nickname.trim()) {
        return json({ error: "닉네임이 필요해요." }, 400);
      }
      if (await isBanned(supabase, userId)) {
        return json({ error: "이용이 제한된 계정이에요.", banned: true }, 403);
      }

      const existingRoomIds = await myRoomIds(supabase, userId);
      if (existingRoomIds.length >= MAX_ROOMS_PER_USER) {
        return json({ error: `방은 최대 ${MAX_ROOMS_PER_USER}개까지만 동시에 참여할 수 있어요.` }, 400);
      }

      let code = generateCode();
      for (let i = 0; i < 5; i++) {
        const { data: dup } = await supabase.from("rooms").select("id").eq("code", code).maybeSingle();
        if (!dup) break;
        code = generateCode();
      }
      const { data: room, error } = await supabase
        .from("rooms")
        .insert({ code, name: name.trim(), created_by: userId })
        .select()
        .single();
      if (error) throw error;

      await supabase
        .from("room_members")
        .insert({ room_id: room.id, user_id: userId, nickname: nickname.trim(), emoji: emoji ?? "🙂" });

      const status = await buildRoomStatus(supabase, room.id, userId);
      return json(status);
    }

    if (action === "join") {
      const { nickname, emoji, code } = body;
      if (!nickname || typeof nickname !== "string" || !nickname.trim() || !code) {
        return json({ error: "닉네임과 초대 코드가 필요해요." }, 400);
      }
      if (await isBanned(supabase, userId)) {
        return json({ error: "이용이 제한된 계정이에요.", banned: true }, 403);
      }

      const { data: room } = await supabase
        .from("rooms")
        .select("*")
        .eq("code", String(code).trim().toUpperCase())
        .maybeSingle();
      if (!room) {
        return json({ error: "존재하지 않는 코드예요. 다시 확인해주세요." }, 404);
      }

      // 이미 이 방 멤버면 그냥 그대로 두고(중복 가입 아님), 새 방일 때만 개수 제한을 확인해요.
      const { data: existingMembership } = await supabase
        .from("room_members")
        .select("room_id")
        .eq("user_id", userId)
        .eq("room_id", room.id)
        .maybeSingle();

      if (!existingMembership) {
        const existingRoomIds = await myRoomIds(supabase, userId);
        if (existingRoomIds.length >= MAX_ROOMS_PER_USER) {
          return json({ error: `방은 최대 ${MAX_ROOMS_PER_USER}개까지만 동시에 참여할 수 있어요.` }, 400);
        }
        await supabase
          .from("room_members")
          .insert({ room_id: room.id, user_id: userId, nickname: nickname.trim(), emoji: emoji ?? "🙂" });
      }

      const status = await buildRoomStatus(supabase, room.id, userId);
      return json(status);
    }

    if (action === "leave") {
      const { roomId } = body;
      if (!roomId || typeof roomId !== "string") {
        return json({ error: "roomId가 필요해요." }, 400);
      }
      await supabase.from("room_members").delete().eq("user_id", userId).eq("room_id", roomId);

      const roomIds = await myRoomIds(supabase, userId);
      const rooms = await buildRoomSummaries(supabase, roomIds);
      return json({ rooms });
    }

    if (action === "comment") {
      const { roomId, targetUserId, body: commentBody } = body;
      if (!roomId || typeof roomId !== "string") {
        return json({ error: "roomId가 필요해요." }, 400);
      }
      if (!targetUserId || typeof targetUserId !== "string") {
        return json({ error: "댓글을 남길 대상이 필요해요." }, 400);
      }
      if (!commentBody || typeof commentBody !== "string" || !commentBody.trim()) {
        return json({ error: "댓글 내용을 입력해주세요." }, 400);
      }
      if (commentBody.trim().length > 80) {
        return json({ error: "댓글은 80자 이내로 적어주세요." }, 400);
      }
      if (await isBanned(supabase, userId)) {
        return json({ error: "이용이 제한된 계정이에요.", banned: true }, 403);
      }

      // 댓글 쓰는 사람이 실제로 이 방(roomId) 멤버인지 확인해요.
      const { data: me } = await supabase
        .from("room_members")
        .select("nickname")
        .eq("user_id", userId)
        .eq("room_id", roomId)
        .maybeSingle();
      if (!me) {
        return json({ error: "이 방의 멤버가 아니에요." }, 400);
      }

      // 댓글 대상도 같은 방(roomId) 멤버여야 해요.
      const { data: target } = await supabase
        .from("room_members")
        .select("room_id")
        .eq("user_id", targetUserId)
        .eq("room_id", roomId)
        .maybeSingle();
      if (!target) {
        return json({ error: "같은 방 멤버한테만 댓글을 남길 수 있어요." }, 400);
      }

      const todayKey = koreaActiveDateKey();
      const { error: insertError } = await supabase.from("room_comments").insert({
        room_id: roomId,
        target_user_id: targetUserId,
        date_key: todayKey,
        author_user_id: userId,
        author_nickname: me.nickname,
        body: commentBody.trim(),
      });
      if (insertError) throw insertError;

      const status = await buildRoomStatus(supabase, roomId, userId);
      return json(status);
    }

    return json({ error: "알 수 없는 요청이에요." }, 400);
  } catch (error) {
    if (error instanceof SessionError) return json({ error: error.message }, 401);
    console.error("room-sync 오류:", error);
    return json({ error: "방 정보를 처리하는 중 오류가 발생했어요." }, 500);
  }
});