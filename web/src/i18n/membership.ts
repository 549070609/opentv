export const membership = {
  'zh-CN': {
    current: (plan: string) => `当前 · ${plan}`,
    local: '本地模式',
    manage: '管理云端账单',
    upgrade: '查看云端定价',
    tierFailure: '上次生成因套餐限制失败，未扣费',
    updated: '已同步最新 OpenDesign 套餐',
    pending: '套餐到账可能延迟，将自动复查。也可点击「刷新余额」。',
  },
  'en-US': {
    current: (plan: string) => `Current · ${plan}`,
    local: 'Local Studio',
    manage: 'Manage cloud billing',
    upgrade: 'View cloud pricing',
    tierFailure: 'Last generation failed due to a plan limit. No charge.',
    updated: 'OpenDesign plan updated.',
    pending: 'Plan updates may take time. We’ll check again, or you can select Refresh balance.',
  },
};
