App({
  onLaunch() {
    // 初始化云开发（需在微信开发者工具开通云开发后填入环境ID）
    if (wx.cloud && !wx.cloud.initialized) {
      try {
        wx.cloud.init({
          env: 'chess-000000',  // TODO: 替换为你的云环境ID
          traceUser: true
        });
      } catch(e) {
        console.warn('云开发未初始化，联机功能不可用');
      }
    }
  },
  globalData: {}
});
