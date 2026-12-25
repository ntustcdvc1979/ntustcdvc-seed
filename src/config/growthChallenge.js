/**
 * 寒假成長挑戰的開放範圍（與 functions/growthChallenge.js 的 ROLLOUT 一致，兩邊要一起改）：
 *   'admin' — 只有管理員會看到邀請、排行榜分頁，也只有管理員能加入（測試中）
 *   'all'   — 所有登入的使用者
 */
export const GROWTH_CHALLENGE_ROLLOUT = 'admin';

/** @param {boolean|null} isAdmin null 代表還在確認身分 */
export const canUseGrowthChallenge = (isAdmin) => GROWTH_CHALLENGE_ROLLOUT === 'all' || isAdmin === true;
