import { Top } from "@toss/tds-mobile";
import { useMemo, useState } from "react";
import { useAppState } from "../context/AppState";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

function formatWon(n: number) {
  const sign = n < 0 ? "-" : "+";
  return `${sign}${Math.abs(n).toLocaleString("ko-KR")}원`;
}

function toDateKey(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export default function CalendarPage() {
  const { history } = useAppState();
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth()); // 0-11
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const todayKey = toDateKey(now.getFullYear(), now.getMonth(), now.getDate());

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const result: { day: number | null; dateKey: string | null }[] = [];
    for (let i = 0; i < firstDay; i++) result.push({ day: null, dateKey: null });
    for (let d = 1; d <= daysInMonth; d++) {
      result.push({ day: d, dateKey: toDateKey(viewYear, viewMonth, d) });
    }
    return result;
  }, [viewYear, viewMonth]);

  const monthTotal = useMemo(() => {
    return cells.reduce((sum, c) => {
      if (c.dateKey && history[c.dateKey]) return sum + history[c.dateKey].total;
      return sum;
    }, 0);
  }, [cells, history]);

  function changeMonth(delta: number) {
    setSelectedKey(null);
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    setViewMonth(m);
    setViewYear(y);
  }

  const selected = selectedKey ? history[selectedKey] : null;

  return (
    <div className="screen">
      <Top
        title={<Top.TitleParagraph size={22}>하루 영수증 캘린더 🗓️</Top.TitleParagraph>}
        subtitleBottom={
          <Top.SubtitleParagraph size={15}>
            도장이 찍힌 날을 눌러보면 그날의 정산 결과를 볼 수 있어요.
          </Top.SubtitleParagraph>
        }
      />

      <div className="cal-header">
        <button className="cal-nav-btn" onClick={() => changeMonth(-1)}>
          ‹
        </button>
        <div className="cal-month-label">
          {viewYear}년 {viewMonth + 1}월
        </div>
        <button className="cal-nav-btn" onClick={() => changeMonth(1)}>
          ›
        </button>
      </div>

      <div className="cal-month-total">
        이번 달 누적 <span className={monthTotal >= 0 ? "plus" : "minus"}>{formatWon(monthTotal)}</span>
      </div>

      <div className="cal-grid cal-weekdays">
        {WEEKDAYS.map((w) => (
          <div key={w} className="cal-weekday">
            {w}
          </div>
        ))}
      </div>

      <div className="cal-grid">
        {cells.map((c, i) => {
          if (c.day === null) return <div key={i} className="cal-cell empty" />;
          const rec = c.dateKey ? history[c.dateKey] : undefined;
          const isToday = c.dateKey === todayKey;
          const isSelected = c.dateKey === selectedKey;
          return (
            <button
              key={i}
              className={`cal-cell ${isToday ? "today" : ""} ${isSelected ? "selected" : ""}`}
              onClick={() => rec && setSelectedKey(c.dateKey)}
              disabled={!rec}
            >
              <span className="cal-day-num">{c.day}</span>
              {rec && (
                <span className={`cal-stamp ${rec.total >= 0 ? "plus" : "minus"}`}>
                  {rec.total >= 0 ? "+" : "-"}
                  {Math.round(Math.abs(rec.total) / 1000)}k
                </span>
              )}
            </button>
          );
        })}
      </div>

      {selected && (
        <div className="cal-detail">
          <div className="cal-detail-header">
            <span>
              {selected.moodEmoji} {selected.headline}
              {selected.grade && <span className="cal-detail-grade">등급 {selected.grade}</span>}
            </span>
            <span className={selected.total >= 0 ? "plus" : "minus"}>{formatWon(selected.total)}</span>
          </div>
          <ul className="cal-detail-items">
            {selected.items.map((item, i) => (
              <li key={i}>
                <span>
                  {item.emoji} {item.label}
                </span>
                <span className={item.tone === "plus" ? "plus" : "minus"}>
                  {formatWon(item.tone === "plus" ? item.amount : -item.amount)}
                </span>
              </li>
            ))}
          </ul>
          {selected.comment && <div className="cal-detail-comment">"{selected.comment}"</div>}
        </div>
      )}
    </div>
  );
}