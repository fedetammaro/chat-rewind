import type { Component } from 'svelte';
import type { YearStats } from '../../core/stats/types.ts';
import FirstOfYear from './FirstOfYear.svelte';
import FirstOfYearTile from './FirstOfYearTile.svelte';
import Hours from './Hours.svelte';
import HoursTile from './HoursTile.svelte';
import Weekdays from './Weekdays.svelte';
import WeekdaysTile from './WeekdaysTile.svelte';
import Heatmap from './Heatmap.svelte';
import HeatmapTile from './HeatmapTile.svelte';
import Streak from './Streak.svelte';
import StreakTile from './StreakTile.svelte';
import BusiestDay from './BusiestDay.svelte';
import BusiestDayTile from './BusiestDayTile.svelte';
import Months from './Months.svelte';
import MonthsTile from './MonthsTile.svelte';
import Intro from './Intro.svelte';
import Outro from './Outro.svelte';
import Totals from './Totals.svelte';
import TotalsTile from './TotalsTile.svelte';
import Emoji from './Emoji.svelte';
import EmojiTile from './EmojiTile.svelte';
import Words from './Words.svelte';
import WordsTile from './WordsTile.svelte';
import Starters from './Starters.svelte';
import StartersTile from './StartersTile.svelte';
import ReplySpeed from './ReplySpeed.svelte';
import ReplySpeedTile from './ReplySpeedTile.svelte';
import Replies from './Replies.svelte';
import RepliesTile from './RepliesTile.svelte';
import NightOwl from './NightOwl.svelte';
import NightOwlTile from './NightOwlTile.svelte';
import Media from './Media.svelte';
import MediaTile from './MediaTile.svelte';
import Reactions from './Reactions.svelte';
import ReactionsTile from './ReactionsTile.svelte';
import Leaderboard from './Leaderboard.svelte';
import LeaderboardTile from './LeaderboardTile.svelte';
import YearOverYear from './YearOverYear.svelte';
import YearOverYearTile from './YearOverYearTile.svelte';
import type { SlideId } from './rules.ts';

type Props = { stats: YearStats };
export const SLIDES: Record<SlideId, { Slide: Component<Props>; Tile?: Component<Props> }> = {
  intro: { Slide: Intro },
  totals: { Slide: Totals, Tile: TotalsTile },
  'first-of-year': { Slide: FirstOfYear, Tile: FirstOfYearTile },
  'hours': { Slide: Hours, Tile: HoursTile },
  'weekdays': { Slide: Weekdays, Tile: WeekdaysTile },
  'heatmap': { Slide: Heatmap, Tile: HeatmapTile },
  'streak': { Slide: Streak, Tile: StreakTile },
  'busiest-day': { Slide: BusiestDay, Tile: BusiestDayTile },
  'months': { Slide: Months, Tile: MonthsTile },
  'emoji': { Slide: Emoji, Tile: EmojiTile },
  'words': { Slide: Words, Tile: WordsTile },
  'starters': { Slide: Starters, Tile: StartersTile },
  'reply-speed': { Slide: ReplySpeed, Tile: ReplySpeedTile },
  'replies': { Slide: Replies, Tile: RepliesTile },
  'night-owl': { Slide: NightOwl, Tile: NightOwlTile },
  'media': { Slide: Media, Tile: MediaTile },
  'reactions': { Slide: Reactions, Tile: ReactionsTile },
  'leaderboard': { Slide: Leaderboard, Tile: LeaderboardTile },
  'year-over-year': { Slide: YearOverYear, Tile: YearOverYearTile },
  outro: { Slide: Outro },
};
