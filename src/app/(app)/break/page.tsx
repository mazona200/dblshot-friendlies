import { requireUser } from "@/lib/auth";
import { activeHuntItems, allHuntItems, myFinds, myGameStats, myWeekDays, weeklyChampions, weeklyPoints } from "@/lib/fun";
import { usersById } from "@/lib/data";
import { dailyPick, formatScore, GAME_IDS, GAMES, SCORING_GAMES_PER_DAY } from "@/lib/games";
import { cairoDate, WEEKDAYS } from "@/lib/time";
import { SplitText } from "@/components/motion";
import { Person, initials } from "@/components/Brand";
import { BreakTimer, GameRoom } from "@/components/games/GameRoom";
import { HuntAdmin } from "@/components/HuntAdmin";

export default async function BreakRoom() {
  const u = await requireUser();
  const canManage = u.isAdmin || u.isHr;
  const [items, finds, board, people, everything, stats, champs, week] = await Promise.all([
    activeHuntItems(), myFinds(u.id), weeklyPoints(), usersById(), canManage ? allHuntItems() : Promise.resolve([]),
    myGameStats(u.id), weeklyChampions(), myWeekDays(u.id),
  ]);
  const foundIds = new Set(finds.filter((f) => items.some((i) => i.id === f.itemId && i.round === f.round)).map((f) => f.itemId));
  const mine = board.find((b) => b.userId === u.id)?.points ?? 0;
  const rank = board.findIndex((b) => b.userId === u.id);
  const pick = dailyPick(cairoDate());
  const name = (id: number) => people.get(id)?.name ?? "Teammate";

  return (
    <div className="stack-lg break-room">
      <div className="view-head"><div className="titles"><span className="label">Break room</span><SplitText text="Recharge in 30" /></div></div>
      <section className="br-hero">
        <div className="br-hero-main">
          <h2>This week</h2>
          <div className="br-week" aria-label="Days you joined in this week">
            {week.map((on, i) => (
              <span key={i} className={on ? "on" : ""}><i aria-hidden="true">{on ? "★" : ""}</i>{WEEKDAYS[i][0]}</span>
            ))}
          </div>
        </div>
        <div className="br-hero-stats">
          <div><b className="num">{mine}</b><span>points this week</span></div>
          <div><b className="num">{rank >= 0 ? `#${rank + 1}` : "–"}</b><span>{board.length ? `of ${board.length} players` : "no players yet"}</span></div>
          <div><b className="num">{foundIds.size}/{items.length}</b><span>hunt finds</span></div>
        </div>
        <div className="br-hero-timer"><BreakTimer /></div>
      </section>

      <section className="stack">
        <div className="block-head"><h2>Games</h2><span className="muted">{GAME_IDS.length} games · new pick every day</span></div>
        <GameRoom
          pick={pick}
          scoringLeft={Math.max(0, SCORING_GAMES_PER_DAY - stats.scoringToday)}
          games={GAME_IDS.map((id) => ({ id, best: stats.best.has(id) ? formatScore(id, stats.best.get(id)!) : null, playsToday: stats.playsToday.get(id) ?? 0 }))}
        />
      </section>

      <div className="dash2 break-grid">
        <div className="col">
          <div className="card block">
            <div className="block-head"><h2>Office hunt 🔎</h2><span className="muted">{foundIds.size}/{items.length} found</span></div>
            {items.length ? (
              <>
                <ul className="hunt-list">
                  {items.map((it) => {
                    const got = foundIds.has(it.id);
                    return (
                      <li key={it.id} className={got ? "got" : ""}>
                        <span className="hunt-mark" aria-hidden="true">{got ? "✓" : "?"}</span>
                        <span className="hunt-text"><b>{got ? it.name : "Mystery item"}</b><small>{it.clue}</small></span>
                        <span className="pill s-info">{it.points} pts</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <div className="empty"><strong>No hunt running</strong>{canManage ? "Add something below and hide it somewhere in the office." : "Ask HR to hide something! Meanwhile, try a game."}</div>
            )}
          </div>
        </div>
        <div className="col">
          <div className="card block">
            <div className="block-head"><h2>Leaderboard</h2><span className="label">This week</span></div>
            {board.length ? (
              <>
                <div className="podium">
                  {[1, 0, 2].map((i) => board[i] ? (
                    <div key={i} className={`pod p${i + 1}`}>
                      <span className="initials">{initials(name(board[i].userId))}</span>
                      <b>{name(board[i].userId).split(" ")[0]}</b>
                      <span className="pod-bar"><span>{i === 0 ? "🥇" : i === 1 ? "🥈" : "🥉"}</span><b className="num">{board[i].points}</b></span>
                    </div>
                  ) : <div key={i} className="pod empty-pod" />)}
                </div>
                {board.length > 3 ? (
                  <ol className="board" start={4}>
                    {board.slice(3, 10).map((b, i) => (
                      <li key={b.userId} className={b.userId === u.id ? "me" : ""}>
                        <span className="board-rank">{i + 4}</span>
                        <Person name={name(b.userId)} small />
                        <b className="num">{b.points}</b>
                      </li>
                    ))}
                  </ol>
                ) : null}
              </>
            ) : (
              <div className="empty">No points yet this week. Be the first!</div>
            )}
          </div>
          <div className="card block">
            <div className="block-head"><h2>Game champions</h2><span className="label">This week</span></div>
            <ul className="champs">
              {GAME_IDS.filter((id) => champs.has(id)).map((id) => {
                const c = champs.get(id);
                return (
                  <li key={id}>
                    <span className="champ-emoji" aria-hidden="true">{GAMES[id].emoji}</span>
                    <span className="champ-text"><b>{GAMES[id].name}</b><small>{c ? `${name(c.userId)}${c.userId === u.id ? " (you)" : ""}` : "Up for grabs"}</small></span>
                    <span className="champ-score num">{c ? formatScore(id, c.score) : "–"}</span>
                  </li>
                );
              })}
            </ul>
            {GAME_IDS.some((id) => !champs.has(id)) ? <p className="hint">Up for grabs: {GAME_IDS.filter((id) => !champs.has(id)).map((id) => `${GAMES[id].emoji} ${GAMES[id].name}`).join(", ")}</p> : null}
          </div>
        </div>
      </div>

      {canManage ? <HuntAdmin items={everything.map((i) => ({ id: i.id, name: i.name, clue: i.clue, points: i.points, round: i.round, active: i.active }))} /> : null}
    </div>
  );
}
