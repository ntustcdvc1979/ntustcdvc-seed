export const theme = {
  green: '#bad32d',    // 清新草綠
  yellow: '#f5be30',   // 活力金黃（也就是 logo 的橘色）
  dark: '#1a1a1a',     // 質感碳黑
  bg: '#fffdf5',       // 暖白底色
  soil: '#4f3829',     // 泥土（取自種子插畫的盆土）
  muted: '#75695c'     // 次要文字：帶一點土色的灰，在暖白底上仍清楚可讀
};

// 按鈕「選到」時的樣式：logo 的橘色底配深色字（白字在這個橘色上對比太低，手機上不好讀）
export const selectedStyle = { backgroundColor: theme.yellow, color: theme.dark };
