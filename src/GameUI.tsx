import { Activity, ArrowRight, Award, CalendarDays, Check, Flame, LockKeyhole, Play, Shield, Trophy, Zap, Dumbbell } from 'lucide-react'
import { BadgeArt } from './BadgeArt'
import { getAvatar, type AvatarId } from './avatars'
import type { WorkoutPlan } from './domain'
import { gameProgress, type Achievement } from './game'

type Progress = ReturnType<typeof gameProgress>


export function QuestHero({ scheduleNotice, plan, stage, completed, reward, onStart, onProgress, avatarId, onChooseAvatar }: {
  scheduleNotice?: { title: string; message: string }; avatarId: AvatarId | null; onChooseAvatar: () => void; plan?: WorkoutPlan; stage: number; completed: boolean; reward: number; onStart: () => void; onProgress: () => void
}) {
  const avatar = getAvatar(avatarId)
  return <section className="quest-hero avatar-hero" style={{ '--hero-accent': avatar?.color ?? '#a78bfa' } as React.CSSProperties}>
    <div className="quest-hero-art" aria-hidden="true">{avatar ? <img src={avatar.src} alt=""/> : <div className="guardian-placeholder"><Shield size={76}/></div>}</div>
    <div className="quest-hero-copy">
      <div className="quest-kicker"><span className="quest-pulse"/> DAILY QUEST</div>
      <h2>{plan?.title ?? scheduleNotice?.title ?? 'Recovery day'}</h2>
      <p>{plan?.focus ?? scheduleNotice?.message ?? 'Take a comfortable rest day.'}</p>
      {!scheduleNotice && <div className="quest-meta">
        {plan && <span><Activity size={15}/> {plan.duration} min</span>}
        <span><Dumbbell size={15}/> {plan?.exercises.length ?? 0} movements</span>
        <span><Zap size={15}/> {completed ? 'Quest logged' : reward > 0 ? `+${reward} XP` : plan ? 'Daily XP earned' : 'Rest day'}</span>
      </div>}
      {plan && <button className="quest-start" onClick={completed ? onProgress : onStart}>
        {completed ? <><Check size={17}/> Quest complete</> : <><Play size={16} fill="currentColor"/> Start quest</>}
      </button>}
      <span className="quest-stage">Training stage {stage + 1} / 4</span>
    </div>
    <button className="avatar-change" onClick={onChooseAvatar}>{avatar ? 'Change avatar' : 'Choose avatar'}</button>
  </section>
}

export function PlayerPanel({ progress, weeklyCount, weeklyGoal, onAchievements, avatarId }: {
  avatarId?: AvatarId | null; progress: Progress; weeklyCount: number; weeklyGoal: number; onAchievements: () => void
}) {
  const percent = Math.min(100, progress.levelXp / progress.needed * 100)
  const unlocked = progress.achievements.filter(a => a.current >= a.goal).length
  return <section className="player-panel" aria-label="Player progress">
    <div className="player-emblem">{getAvatar(avatarId) ? <img src={getAvatar(avatarId)!.portraitSrc} alt=""/> : <Award size={28}/>}</div>
    <div className="player-main">
      <div className="player-heading"><div><span className="game-label">PLAYER RANK</span><h2>Level {progress.level} <span>· {progress.rank}</span></h2></div><strong>{progress.levelXp} / {progress.needed} XP</strong></div>
      <div className="xp-track" role="progressbar" aria-label="Experience to next level" aria-valuenow={progress.levelXp} aria-valuemin={0} aria-valuemax={progress.needed}><i style={{ width: `${percent}%` }}/></div>
      <div className="player-foot"><span><Zap size={13}/> {progress.xp} total XP</span><span><Flame size={13}/> {progress.streak} day rhythm</span></div>
    </div>
    <button className="player-badge" onClick={onAchievements}><Trophy size={20}/><strong>{unlocked}/{progress.achievements.length}</strong><span>Badges</span></button>
    <div className="player-week"><span className="game-label">WEEKLY QUESTS</span><strong>{weeklyCount}<small> / {weeklyGoal}</small></strong></div>
  </section>
}

function Badge({ achievement }: { achievement: Achievement }) {
  const unlocked = achievement.current >= achievement.goal
  return <article className={`achievement-card badge-rarity-${achievement.rarity} ${unlocked ? 'unlocked' : 'locked'}`}>
    <BadgeArt id={achievement.id} unlocked={unlocked}/>
    <div className="achievement-copy"><div className="achievement-tags">
      <span className="achievement-state">{unlocked ? <><Check size={14}/> Unlocked</> : <><LockKeyhole size={14}/> Locked</>}</span>
      <span className="achievement-rarity">{achievement.rarity}</span>
    </div>
      <h3>{achievement.name}</h3><p>{achievement.description}</p>
      <div className="achievement-progress">
        <progress value={Math.min(achievement.current, achievement.goal)} max={achievement.goal}
          aria-label={`${achievement.name} progress`}/>
        <small aria-hidden="true">{Math.min(achievement.current, achievement.goal)} / {achievement.goal}</small>
      </div>
    </div>
  </article>
}
export function AchievementPreview({ progress, onOpen }: { progress: Progress; onOpen: () => void }) {
  const sorted = [...progress.achievements].sort((a, b) => Number(b.current >= b.goal) - Number(a.current >= a.goal))
  return <section className="achievement-preview">
    <div className="section-title"><div><div className="eyebrow">TROPHY ROOM</div><h2>Achievements</h2></div>
      <button className="text-link" onClick={onOpen}>View all <ArrowRight size={15}/></button></div>
    <div className="achievement-grid">{sorted.slice(0, 3).map(a => <Badge key={a.id} achievement={a}/>)}</div>
  </section>
}
export function AchievementsPage({ progress }: { progress: Progress }) {
  const unlocked = progress.achievements.filter(a => a.current >= a.goal).length
  return <>
    <div className="welcome-row"><div><div className="eyebrow">TROPHY ROOM</div><h1>Badges<span>.</span></h1></div></div>
    <div className="achievement-summary"><Trophy size={22}/><div><strong>{unlocked} of {progress.achievements.length} badges unlocked</strong><span>Each badge tracks your own history.</span></div></div>
    <div className="achievement-grid all-achievements">{progress.achievements.map(a => <Badge key={a.id} achievement={a}/>)}</div>
    <p className="game-note"><CalendarDays size={16}/> XP is capped at one quest reward per day. Recovery counts toward your rhythm; rest whenever you need it.</p>
  </>
}
