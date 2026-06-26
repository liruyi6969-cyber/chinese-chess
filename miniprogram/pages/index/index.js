Page({
  onStartPvP() {
    wx.navigateTo({ url: '/pages/game/game?mode=pvp' });
  },
  onStartAi() {
    wx.navigateTo({ url: '/pages/game/game?mode=ai' });
  },
  onStartOnline() {
    wx.navigateTo({ url: '/pages/game/game?mode=online' });
  }
});
