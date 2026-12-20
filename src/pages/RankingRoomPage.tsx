import { Button, Top } from "@toss/tds-mobile";
import { useEffect, useMemo, useState } from "react";
import { useAppState } from "../context/AppState";
import { getAnonymousUserId } from "../lib/anonymousUser";
import { listMyRooms, getRoomStatus, createRoom, joinRoom, leaveRoom, postComment } from "../lib/roomApi";
import type { RoomMember, RoomInfo, RoomSummary } from "../lib/roomApi";
import { reportUser, blockUser, unblockUser, getBlockedUsers } from "../lib/moderationApi";
import type { BlockedUser, ReportReason } from "../lib/moderationApi";
import CharacterIcon, { CHARACTER_IDS, characterLabel } from "../components/CharacterIcon";
import BannerAd from "../components/BannerAd";

const REPORT_REASONS: ReportReason[] = ["부적절한 닉네임", "불쾌한 콘텐츠", "스팸/도배", "기타"];
// 서버(room-sync)의 MAX_ROOMS_PER_USER와 반드시 같은 값으로 맞춰둘 것 — 화면에 안내 문구를
// 정확히 보여주기 위한 값이라, 여기서 바꾸면 서버 쪽도 같이 바꿔야 해요.
const MAX_ROOMS = 5;

function formatWon(n: number) {
  const sign = n < 0 ? "-" : "+";
  return `${sign}${Math.abs(n).toLocaleString("ko-KR")}원`;
}

interface RankingRoomPageProps {
  onGoReceipt: () => void;
  onGoHome: () => void;
}

// 찐친 랭킹방 — 진짜 서버(room-sync Edge Function)에 연결된 버전이에요.
// 2026-07-24부터 한 사람이 여러 방에 동시에 속할 수 있어요(열품타 스타일): 방 목록 화면에서
// "+ 새 방 만들기" / "코드로 참여하기"로 계속 방을 늘릴 수 있고(최대 MAX_ROOMS개), 방 하나를
// 탭하면 그 방의 오늘 정산 순위 화면으로 들어가요. 방 안에서 "이 방 나가기"로 그 방만 나갈 수
// 있고, 다른 방엔 영향 없어요.
export default function RankingRoomPage({ onGoReceipt, onGoHome }: RankingRoomPageProps) {
  const myUserId = getAnonymousUserId();
  const { receipt } = useAppState();

  // ── 방 목록 ──────────────────────────────────────────
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [roomsError, setRoomsError] = useState<string | null>(null);

  // ── 선택된 방의 상세(순위) ────────────────────────────
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [leavingRoom, setLeavingRoom] = useState(false);

  // ── 방 만들기/참여하기 폼 (방 목록 화면에서 토글로 보여줌) ──
  const [formMode, setFormMode] = useState<"none" | "create" | "join">("none");
  const [roomName, setRoomName] = useState("");
  const [nickname, setNickname] = useState("");
  const [selectedEmoji, setSelectedEmoji] = useState<string>(CHARACTER_IDS[0]);
  const [joinCode, setJoinCode] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [copied, setCopied] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [postingCommentFor, setPostingCommentFor] = useState<string | null>(null);

  // 신고 · 차단 관련 상태
  const [menuUserId, setMenuUserId] = useState<string | null>(null);
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [moderationMessage, setModerationMessage] = useState<string | null>(null);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUser[]>([]);
  const [showBlockedManager, setShowBlockedManager] = useState(false);

  async function refreshBlockedUsers() {
    try {
      setBlockedUsers(await getBlockedUsers());
    } catch (error) {
      console.error("차단 목록 조회 실패:", error);
    }
  }

  async function refreshRooms() {
    setLoadingRooms(true);
    setRoomsError(null);
    try {
      const { rooms: list } = await listMyRooms();
      setRooms(list);
    } catch (error) {
      console.error("방 목록 조회 실패:", error);
      setRoomsError(error instanceof Error ? error.message : "방 목록을 불러오지 못했어요.");
    } finally {
      setLoadingRooms(false);
    }
  }

  async function openRoom(roomId: string) {
    setSelectedRoomId(roomId);
    setLoadingDetail(true);
    setDetailError(null);
    setExpandedId(null);
    try {
      const status = await getRoomStatus(roomId);
      setRoom(status.room);
      setMembers(status.members);
    } catch (error) {
      console.error("방 상세 조회 실패:", error);
      setDetailError(error instanceof Error ? error.message : "방 정보를 불러오지 못했어요.");
    } finally {
      setLoadingDetail(false);
    }
  }

  async function refreshDetail() {
    if (!selectedRoomId) return;
    await openRoom(selectedRoomId);
  }

  useEffect(() => {
    refreshRooms();
    refreshBlockedUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function backToList() {
    setSelectedRoomId(null);
    setRoom(null);
    setMembers([]);
    setDetailError(null);
    setMenuUserId(null);
    setReportTargetId(null);
    refreshRooms();
  }

  function resetForm() {
    setFormMode("none");
    setRoomName("");
    setJoinCode("");
    setActionError(null);
  }

  async function handleCreate() {
    if (!roomName.trim() || !nickname.trim() || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const status = await createRoom(roomName.trim(), nickname.trim(), selectedEmoji);
      setRoom(status.room);
      setMembers(status.members);
      setSelectedRoomId(status.room.id);
      resetForm();
      refreshRooms();
    } catch (error) {
      console.error("방 만들기 실패:", error);
      setActionError(error instanceof Error ? error.message : "방을 만드는 데 실패했어요.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleJoin() {
    if (!nickname.trim() || !joinCode.trim() || actionLoading) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const status = await joinRoom(joinCode.trim(), nickname.trim(), selectedEmoji);
      setRoom(status.room);
      setMembers(status.members);
      setSelectedRoomId(status.room.id);
      resetForm();
      refreshRooms();
    } catch (error) {
      console.error("방 참여 실패:", error);
      setActionError(error instanceof Error ? error.message : "방 참여에 실패했어요.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleLeave() {
    if (!selectedRoomId || leavingRoom) return;
    setLeavingRoom(true);
    try {
      const { rooms: list } = await leaveRoom(selectedRoomId);
      setRooms(list);
      setSelectedRoomId(null);
      setRoom(null);
      setMembers([]);
    } catch (error) {
      console.error("방 나가기 실패:", error);
      showModerationMessage(error instanceof Error ? error.message : "방 나가기에 실패했어요.");
    } finally {
      setLeavingRoom(false);
    }
  }

  async function handleCopyCode() {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (error) {
      console.info("클립보드 복사 미지원 환경 — 코드를 직접 알려주세요:", error);
    }
  }

  function showModerationMessage(msg: string) {
    setModerationMessage(msg);
    setTimeout(() => setModerationMessage(null), 2500);
  }

  async function handleReport(targetUserId: string, targetNickname: string, reason: ReportReason) {
    if (!room) return;
    try {
      await reportUser(targetUserId, targetNickname, room.id, reason);
      showModerationMessage("신고했어요. 확인 후 처리할게요.");
    } catch (error) {
      console.error("신고 실패:", error);
      showModerationMessage(error instanceof Error ? error.message : "신고에 실패했어요.");
    } finally {
      setReportTargetId(null);
      setMenuUserId(null);
    }
  }

  async function handleBlock(targetUserId: string, targetNickname: string) {
    try {
      await blockUser(targetUserId, targetNickname);
      showModerationMessage(`${targetNickname}님을 차단했어요.`);
      await Promise.all([refreshDetail(), refreshBlockedUsers()]);
    } catch (error) {
      console.error("차단 실패:", error);
      showModerationMessage(error instanceof Error ? error.message : "차단에 실패했어요.");
    } finally {
      setMenuUserId(null);
    }
  }

  async function handleUnblock(targetUserId: string) {
    try {
      await unblockUser(targetUserId);
      await Promise.all([refreshDetail(), refreshBlockedUsers()]);
    } catch (error) {
      console.error("차단 해제 실패:", error);
    }
  }

  // 댓글은 서버(room_comments 테이블)에 저장돼서 방 멤버 전체한테 보여요.
  async function handlePostComment(targetUserId: string) {
    if (!selectedRoomId) return;
    const body = (commentDrafts[targetUserId] ?? "").trim();
    if (!body || postingCommentFor) return;
    setPostingCommentFor(targetUserId);
    try {
      await postComment(selectedRoomId, targetUserId, body);
      setCommentDrafts((prev) => ({ ...prev, [targetUserId]: "" }));
      await refreshDetail();
    } catch (error) {
      console.error("댓글 등록 실패:", error);
      showModerationMessage(error instanceof Error ? error.message : "댓글 등록에 실패했어요.");
    } finally {
      setPostingCommentFor(null);
    }
  }

  // 내가 오늘 정산을 이미 했는지 (서버가 내려준 내 멤버 정보 기준).
  const iSubmittedToday = useMemo(
    () => members.some((m) => m.userId === myUserId && m.hasReceiptToday),
    [members, myUserId]
  );
  const hasLockedFriends = useMemo(() => members.some((m) => m.locked), [members]);

  const sortedMembers = useMemo(() => {
    if (!iSubmittedToday) {
      return [...members].sort((a, b) => a.nickname.localeCompare(b.nickname, "ko"));
    }
    return [...members].sort((a, b) => b.total - a.total);
  }, [members, iSubmittedToday]);

  const roomLimitReached = rooms.length >= MAX_ROOMS;

  // ── 참여 정보 입력 폼(방 만들기/참여하기 공통 — 닉네임/캐릭터 + 방 이름 or 코드) ──
  const renderJoinCreateForm = () => (
    <div style={{ padding: "0 24px", display: "flex", flexDirection: "column", gap: 16 }}>
      {formMode === "create" && (
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 8 }}>방 이름</div>
          <input
            className="day-input"
            style={{ height: 44, padding: "0 14px" }}
            placeholder="예: 갓생메이트, 우리팀 정산방"
            value={roomName}
            onChange={(e) => setRoomName(e.target.value)}
            maxLength={20}
          />
        </div>
      )}

      {formMode === "join" && (
        <div>
          <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 8 }}>초대 코드</div>
          <input
            className="day-input"
            style={{ height: 44, padding: "0 14px", textTransform: "uppercase" }}
            placeholder="친구한테 받은 초대 코드 (예: AB12CD)"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value)}
            maxLength={6}
          />
        </div>
      )}

      <div>
        <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 8 }}>닉네임</div>
        <input
          className="day-input"
          style={{ height: 44, padding: "0 14px" }}
          placeholder="방에서 보여질 이름"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={12}
        />
      </div>

      <div>
        <div style={{ fontSize: 13.5, fontWeight: 600, marginBottom: 8 }}>캐릭터</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {CHARACTER_IDS.map((c) => (
            <button
              key={c}
              onClick={() => setSelectedEmoji(c)}
              aria-label={characterLabel(c)}
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                border: selectedEmoji === c ? "2px solid #3182F6" : "1px solid #F0E4D6",
                background: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <CharacterIcon id={c} size={28} />
            </button>
          ))}
        </div>
      </div>

      {actionError && <div style={{ color: "#F04452", fontSize: 13 }}>{actionError}</div>}

      <div style={{ display: "flex", gap: 8 }}>
        <Button variant="weak" onClick={resetForm} disabled={actionLoading}>
          취소
        </Button>
        <Button
          color="dark"
          onClick={formMode === "create" ? handleCreate : handleJoin}
          loading={actionLoading}
          disabled={!nickname.trim() || (formMode === "create" ? !roomName.trim() : !joinCode.trim())}
        >
          {formMode === "create" ? "방 만들기" : "참여하기"}
        </Button>
      </div>
    </div>
  );

  // ── 방 상세(선택된 방) 화면 ──────────────────────────
  if (selectedRoomId) {
    if (loadingDetail) {
      return (
        <div className="screen">
          <Top title={<Top.TitleParagraph size={22}>찐친 랭킹방 🏆</Top.TitleParagraph>} />
          <div style={{ padding: "24px" }}>불러오는 중...</div>
        </div>
      );
    }

    if (detailError || !room) {
      return (
        <div className="screen">
          <Top title={<Top.TitleParagraph size={22}>찐친 랭킹방 🏆</Top.TitleParagraph>} />
          <div style={{ padding: "24px" }}>
            <div style={{ color: "#F04452", fontSize: 13, marginBottom: 12 }}>
              {detailError ?? "방 정보를 불러오지 못했어요."}
            </div>
            <Button variant="weak" size="small" onClick={backToList}>
              ← 방 목록으로
            </Button>
          </div>
        </div>
      );
    }

    return (
      <div className="screen">
        <Top
          title={<Top.TitleParagraph size={22}>{room.name || "찐친 랭킹방"} 🏆</Top.TitleParagraph>}
          subtitleBottom={
            <Top.SubtitleParagraph size={15}>
              {iSubmittedToday
                ? "오늘 하루 정산한 친구들만 순위에 반영돼요. 아직 안 한 친구는 0원으로 보여요."
                : "내가 오늘 정산을 먼저 끝내야 친구들 금액이 보여요. 아직은 이름순으로만 보여드려요."}
            </Top.SubtitleParagraph>
          }
        />

        <div style={{ margin: "0 24px 12px" }}>
          <button
            onClick={backToList}
            style={{ border: "none", background: "none", color: "#8B7C6E", fontSize: 12.5, padding: 0 }}
          >
            ← 방 목록으로
          </button>
        </div>

        {!iSubmittedToday && hasLockedFriends && (
          <div
            style={{
              margin: "0 24px 16px",
              padding: "14px 16px",
              background: "#191F28",
              borderRadius: 14,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div style={{ color: "#fff" }}>
              <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 2 }}>
                🔒 친구들 오늘 정산이 궁금해요?
              </div>
              <div style={{ fontSize: 12, color: "#B0B8C1" }}>내가 먼저 정산하면 바로 열려요</div>
            </div>
            <button
              onClick={onGoHome}
              style={{
                border: "none",
                background: "#3182F6",
                color: "#fff",
                borderRadius: 10,
                padding: "9px 14px",
                fontSize: 12.5,
                fontWeight: 700,
                whiteSpace: "nowrap",
              }}
            >
              정산하러 가기
            </button>
          </div>
        )}

        <div
          style={{
            margin: "0 24px 16px",
            padding: "12px 16px",
            background: "#F2F4F6",
            borderRadius: 12,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ fontSize: 13 }}>
            초대 코드 <b style={{ letterSpacing: 2, fontSize: 15 }}>{room.code}</b>
          </div>
          <button
            onClick={handleCopyCode}
            style={{
              border: "none",
              background: "#fff",
              borderRadius: 8,
              padding: "6px 12px",
              fontSize: 12.5,
              fontWeight: 700,
              color: "#3182F6",
            }}
          >
            {copied ? "복사됨!" : "코드 복사"}
          </button>
        </div>

        {moderationMessage && (
          <div
            style={{
              margin: "0 24px 12px",
              padding: "10px 14px",
              background: "#191F28",
              color: "#fff",
              borderRadius: 10,
              fontSize: 12.5,
            }}
          >
            {moderationMessage}
          </div>
        )}

        <div style={{ margin: "0 24px 16px" }}>
          <button
            onClick={() => setShowBlockedManager((v) => !v)}
            style={{ border: "none", background: "none", color: "#8B7C6E", fontSize: 12, padding: 0 }}
          >
            차단한 친구 관리 {blockedUsers.length > 0 ? `(${blockedUsers.length})` : ""} {showBlockedManager ? "▲" : "▼"}
          </button>
          {showBlockedManager && (
            <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
              {blockedUsers.length === 0 && (
                <div style={{ fontSize: 12.5, color: "#8B7C6E" }}>차단한 친구가 없어요.</div>
              )}
              {blockedUsers.map((b) => (
                <div
                  key={b.userId}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    background: "#F2F4F6",
                    borderRadius: 8,
                    padding: "8px 12px",
                    fontSize: 12.5,
                  }}
                >
                  <span>{b.nickname ?? "(알 수 없음)"}</span>
                  <button
                    onClick={() => handleUnblock(b.userId)}
                    style={{ border: "none", background: "none", color: "#3182F6", fontWeight: 700, fontSize: 12 }}
                  >
                    차단 해제
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="ranking-list">
          {sortedMembers.map((m, idx) => {
            const isMe = m.userId === myUserId;
            // 순위 배지(👑/🗑️)는 "실제 금액 기준 정렬"일 때만 의미가 있어요.
            const isTop = iSubmittedToday && idx === 0 && sortedMembers.length > 1;
            const isBottom = iSubmittedToday && idx === sortedMembers.length - 1 && sortedMembers.length > 1;
            const isExpanded = expandedId === m.userId;
            return (
              <div key={m.userId} className={`ranking-card ${isMe ? "me" : ""}`}>
                <button
                  className="ranking-row"
                  onClick={() => {
                    if (m.locked) return;
                    setExpandedId(isExpanded ? null : m.userId);
                  }}
                >
                  <div className="ranking-rank">
                    {isTop ? "👑" : isBottom ? "🗑️" : iSubmittedToday ? `${idx + 1}` : "・"}
                  </div>
                  <div className="ranking-emoji">
                    <CharacterIcon id={m.emoji} size={30} />
                  </div>
                  <div className="ranking-name-block">
                    <div className="ranking-name">
                      {m.nickname}
                      {isMe && " (나)"}
                      {isTop && <span className="badge badge-gold">오늘의 갓생러</span>}
                      {isBottom && <span className="badge badge-dark">오늘의 적자왕</span>}
                    </div>
                    {m.locked ? (
                      <div className="ranking-total locked">🔒 나부터 정산하면 볼 수 있어요</div>
                    ) : (
                      <div className={`ranking-total ${m.total >= 0 ? "plus" : "minus"}`}>
                        {m.hasReceiptToday ? formatWon(m.total) : "아직 정산 전"}
                      </div>
                    )}
                  </div>
                  <div className="expand-caret">{m.locked ? "" : isExpanded ? "▲" : "▼"}</div>
                </button>

                {!isMe && (
                  <div style={{ padding: "0 16px 8px", display: "flex", justifyContent: "flex-end" }}>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setReportTargetId(null);
                        setMenuUserId(menuUserId === m.userId ? null : m.userId);
                      }}
                      style={{ border: "none", background: "none", color: "#8B7C6E", fontSize: 12 }}
                    >
                      ⋯ 신고/차단
                    </button>
                  </div>
                )}

                {!isMe && menuUserId === m.userId && (
                  <div
                    style={{
                      margin: "0 16px 12px",
                      padding: "12px",
                      background: "#F2F4F6",
                      borderRadius: 10,
                      display: "flex",
                      flexDirection: "column",
                      gap: 8,
                    }}
                  >
                    {reportTargetId !== m.userId ? (
                      <>
                        <button
                          onClick={() => setReportTargetId(m.userId)}
                          style={{
                            border: "none",
                            background: "#fff",
                            borderRadius: 8,
                            padding: "10px 0",
                            fontSize: 13,
                            fontWeight: 700,
                          }}
                        >
                          🚩 신고하기
                        </button>
                        <button
                          onClick={() => handleBlock(m.userId, m.nickname)}
                          style={{
                            border: "none",
                            background: "#fff",
                            borderRadius: 8,
                            padding: "10px 0",
                            fontSize: 13,
                            fontWeight: 700,
                            color: "#F04452",
                          }}
                        >
                          🚫 차단하기
                        </button>
                      </>
                    ) : (
                      <>
                        <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 2 }}>신고 사유를 골라주세요</div>
                        {REPORT_REASONS.map((reason) => (
                          <button
                            key={reason}
                            onClick={() => handleReport(m.userId, m.nickname, reason)}
                            style={{
                              border: "none",
                              background: "#fff",
                              borderRadius: 8,
                              padding: "9px 0",
                              fontSize: 12.5,
                            }}
                          >
                            {reason}
                          </button>
                        ))}
                      </>
                    )}
                  </div>
                )}

                {!m.locked && (
                  <div className="comment-section" onClick={(e) => e.stopPropagation()}>
                    {m.comments && m.comments.length > 0 && (
                      <ul className="comment-list">
                        {m.comments.map((c) => (
                          <li key={c.id} className="comment-item">
                            <span className="comment-author">{c.authorNickname}</span>
                            <span className="comment-body">{c.body}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="comment-input-row">
                      <input
                        className="comment-input"
                        placeholder={isMe ? "셀프 댓글도 환영이에요" : `${m.nickname}님에게 한마디`}
                        value={commentDrafts[m.userId] ?? ""}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [m.userId]: e.target.value }))
                        }
                        maxLength={80}
                      />
                      <button
                        className="comment-send-btn"
                        onClick={() => handlePostComment(m.userId)}
                        disabled={
                          !(commentDrafts[m.userId] ?? "").trim() || postingCommentFor === m.userId
                        }
                      >
                        {postingCommentFor === m.userId ? "..." : "등록"}
                      </button>
                    </div>
                  </div>
                )}

                {isExpanded && m.items.length > 0 && (
                  <ul className="expanded-items">
                    {m.items.map((item, i) => {
                      const itemKey = `${m.userId}-item-${i}`;
                      return (
                        <li key={itemKey}>
                          <div className="expanded-item-row">
                            <span>
                              {item.emoji} {item.label}
                            </span>
                            <span className={item.tone === "plus" ? "plus" : "minus"}>
                              {formatWon(item.tone === "plus" ? item.amount : -item.amount)}
                            </span>
                          </div>
                          {item.description && (
                            <div className="expanded-item-desc">"{item.description}"</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        <BannerAd />

        <div style={{ display: "flex", flexDirection: "column", gap: "4px", padding: "12px 24px 24px" }}>
          {receipt && (
            <Button variant="weak" size="small" onClick={onGoReceipt}>
              ← 내 영수증으로
            </Button>
          )}
          <Button variant="weak" size="small" onClick={refreshDetail}>
            순위 새로고침
          </Button>
          <Button variant="weak" size="small" onClick={handleLeave} loading={leavingRoom}>
            이 방 나가기
          </Button>
        </div>
      </div>
    );
  }

  // ── 방 목록 화면 ──────────────────────────────────────
  return (
    <div className="screen">
      <Top
        title={<Top.TitleParagraph size={22}>찐친 랭킹방 🏆</Top.TitleParagraph>}
        subtitleBottom={
          <Top.SubtitleParagraph size={15}>
            친구들이랑 같이 정산 순위를 겨뤄보세요. 최대 {MAX_ROOMS}개 방에 동시에 참여할 수 있어요.
          </Top.SubtitleParagraph>
        }
      />

      {roomsError && (
        <div style={{ color: "#F04452", fontSize: 13, padding: "0 24px 12px" }}>{roomsError}</div>
      )}

      {loadingRooms ? (
        <div style={{ padding: "0 24px" }}>불러오는 중...</div>
      ) : (
        <>
          {rooms.length === 0 && formMode === "none" && (
            <div
              style={{
                margin: "0 24px 16px",
                padding: "20px 16px",
                background: "#F2F4F6",
                borderRadius: 14,
                textAlign: "center",
                fontSize: 13.5,
                color: "#4E5968",
              }}
            >
              아직 참여 중인 방이 없어요. 새로 만들거나, 친구한테 받은 코드로 들어가보세요.
            </div>
          )}

          {rooms.length > 0 && (
            <div style={{ margin: "0 24px 16px", display: "flex", flexDirection: "column", gap: 10 }}>
              {rooms.map((r) => (
                <button key={r.id} className="room-card" onClick={() => openRoom(r.id)}>
                  <div className="room-card-name">{r.name || "이름 없는 방"}</div>
                  <div className="room-card-meta">
                    멤버 {r.memberCount}명 · 코드 {r.code}
                  </div>
                </button>
              ))}
            </div>
          )}

          {formMode === "none" && (
            <div style={{ margin: "0 24px 8px", display: "flex", gap: 8 }}>
              <Button variant="weak" onClick={() => setFormMode("create")} disabled={roomLimitReached}>
                + 새 방 만들기
              </Button>
              <Button variant="weak" onClick={() => setFormMode("join")} disabled={roomLimitReached}>
                코드로 참여하기
              </Button>
            </div>
          )}

          {roomLimitReached && formMode === "none" && (
            <div style={{ margin: "0 24px 16px", fontSize: 12.5, color: "#8B7C6E" }}>
              방은 최대 {MAX_ROOMS}개까지 동시에 참여할 수 있어요. 더 만들거나 참여하려면 기존 방에서
              먼저 나가주세요.
            </div>
          )}

          {formMode !== "none" && renderJoinCreateForm()}

          {formMode === "none" && (
            <div style={{ padding: "20px 24px" }}>
              <Button variant="weak" size="small" onClick={onGoHome}>
                나중에 할래요
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
