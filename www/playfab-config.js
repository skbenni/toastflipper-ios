// Optional PlayFab configuration.
// Local device leaderboards are the default because they need no account,
// dashboard setup, CloudScript, or secret key. Set enabled to true only after
// the PlayFab title and SubmitLevelCompletion CloudScript handler are ready.
// Never put a PlayFab secret key in this file or any browser-delivered asset.
export const PLAYFAB_CONFIG = Object.freeze({
  enabled: false,
  titleId: '1E017',
  leaderboardStatisticPrefix: 'ToastLevelTime_',
  submitFunctionName: 'SubmitLevelCompletion',
});
