// src/lib/roomApi.ts
//
// "찐친 랭킹방" 서버(room-sync Edge Function) 호출하는 함수들을 모아놨어요.
// 2026-07-24부터 한 사람이 여러 방에 동시에 속할 수 있어요(열품타 스타일) — 그래서 방 하나를
// 콕 집어 조회/댓글달기 할 땐 항상 roomId를 같이 보내야 해요.

import { getAnonymousUserId } from "./anonymousUser";
import { callFunction } from "./session";
import type { ReceiptItem } from "../types";

export interface RoomComment {
  id: string;
  authorUserId: string;
  authorNickname: string;
  body: string;
  createdAt: string;
}

export interface RoomMember {
  userId: string;
  nickname: string;
  emoji: string;
  total: number;
  headline: string | null;
  moodEmoji: string | null;
  items: ReceiptItem[];
  hasReceiptToday: boolean;
  /** true면 이 멤버는 오늘 정산을 했지만, "내가" 아직 오늘 정산 전이라 서버가 금액/헤드라인/
   * 항목을 감춰서 내려준 상태예요(블러 게이팅). total/headline/moodEmoji/items는 이때 의미 없는
   * 값(0, null, [])이니 화면에는 잠금 표시만 보여주세요. */
  locked: boolean;
  /** 이 사람의 오늘 정산에 달린 댓글들(오래된 순). locked 상태일 땐 서버가 항상 빈 배열을 줘요. */
  comments: RoomComment[];
}

export interface RoomInfo {
  id: string;
  code: string;
  name: string;
}

export interface RoomStatus {
  room: RoomInfo;
  members: RoomMember[];
}

/** 방 목록 화면에 쓰는 간단한 정보(순위/멤버 상세까진 필요 없음). */
export interface RoomSummary {
  id: string;
  code: string;
  name: string;
  memberCount: number;
}

async function callRoom<T>(body: Record<string, unknown>): Promise<T> {
  const res = await callFunction("room-sync", body);

  const resJson = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(resJson.error ?? "방 정보를 불러오지 못했어요.");
  }
  return resJson as T;
}

/** 내가 지금 속한 방 목록(간단 정보)을 가져와요. */
export function listMyRooms(): Promise<{ rooms: RoomSummary[] }> {
  return callRoom({ action: "list", userId: getAnonymousUserId() });
}

/** 방 하나(roomId)의 상세(멤버/순위/댓글)를 가져와요. 내가 그 방 멤버가 아니면 에러가 나요. */
export function getRoomStatus(roomId: string): Promise<RoomStatus> {
  return callRoom({ action: "status", userId: getAnonymousUserId(), roomId });
}

/** 새 방을 만들어요. 방 이름을 직접 정해요 — 만들어지면 초대 코드가 바로 나와요. */
export function createRoom(name: string, nickname: string, emoji: string): Promise<RoomStatus> {
  return callRoom({ action: "create", userId: getAnonymousUserId(), name, nickname, emoji });
}

/** 초대 코드로 기존 방에 "추가로" 들어가요 — 이미 있던 다른 방에서는 안 빠져요. */
export function joinRoom(code: string, nickname: string, emoji: string): Promise<RoomStatus> {
  return callRoom({ action: "join", userId: getAnonymousUserId(), nickname, emoji, code });
}

/** 방 하나에서 나가요. 다른 방엔 영향 없어요. 나간 뒤 최신 방 목록을 돌려줘요. */
export function leaveRoom(roomId: string): Promise<{ rooms: RoomSummary[] }> {
  return callRoom({ action: "leave", userId: getAnonymousUserId(), roomId });
}

/** 방 하나(roomId) 안에서 targetUserId의 "오늘" 정산에 댓글을 달아요. */
export function postComment(roomId: string, targetUserId: string, body: string): Promise<RoomStatus> {
  return callRoom({ action: "comment", userId: getAnonymousUserId(), roomId, targetUserId, body });
}