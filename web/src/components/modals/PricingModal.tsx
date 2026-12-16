import { ConfirmBillingWorkspace } from '../common/ConfirmBillingWorkspace';
import RiArrowRightUpLine from 'open-design-ui/icons/arrow-right-up-line';
import RiCheckLine from 'open-design-ui/icons/check-line';
import RiCloseLine from 'open-design-ui/icons/close-line';
import RiLoginBoxLine from 'open-design-ui/icons/login-box-line';
import RiBarChartLine from 'open-design-ui/icons/bar-chart-line';
import RiPriceTagLine from 'open-design-ui/icons/price-tag-line';
import { CURATED_MODELS, findCuratedModel, FLAGSHIP_VIDEO_BENCHMARK_USD_PER_SEC, quoteModelGenerationCostUsd } from '@shared/model-presets';
import { membership } from '../../i18n/membership';
import { formatPlanTierLabel, pendingPlanLabel } from '../../utils/accountBilling';
import { isPaidMultimodalPlan } from '../../utils/monetization';
import { planLabel, useAppStore } from '../../store/useAppStore';
import { useI18n } from '../../store/useI18n';
import { Button } from 'open-design-ui/button';
import { AttributedOutboundLink } from '../common/AttributedOutboundLink';

function formatVideoModeLabel(modes: string[] | undefined, isZh: boolean): string {
  if (!modes || modes.length === 0) return isZh ? '视频生成' : 'Video';
  if (modes.includes('image-to-video') && modes.includes('text-to-video')) {
    return isZh ? '图生 / 文生视频' : 'Image & Text to Video';
  }
  if (modes.includes('image-to-video')) return isZh ? '用图片生成视频' : 'Image to Video';
  if (modes.includes('text-to-video')) return isZh ? '用文字生成视频' : 'Text to Video';
  return isZh ? '视频生成' : 'Video';
}

export function PricingModal() {
  const t = useI18n();
  const locale = useAppStore((s) => s.locale);
  const copy = membership[locale];
  const isZh = locale === 'zh-CN';
  const accountStatus = useAppStore((s) => s.accountStatus);
  const loginOpenDesign = useAppStore((s) => s.loginOpenDesign);
  const closeModal = useAppStore((s) => s.closeModal);
  const openModal = useAppStore((s) => s.openModal);

  const budgetVideos = CURATED_MODELS.filter(
    (m) => m.modality === 'video' && m.costTier === 'budget-10x',
  ).slice(0, 4);

  const expired = useAppStore(s => s.sessionExpired);
  const workspace = !expired && accountStatus?.activeWorkspace;
  const signedIn = accountStatus?.signedIn;
  const tier = useAppStore(planLabel);
  const plan = expired || accountStatus?.workspaceConfirmationRequired ? undefined : tier;
  const isMember = signedIn && isPaidMultimodalPlan(plan);
  const memberLabel = formatPlanTierLabel(plan, isZh) ?? pendingPlanLabel(isZh);
  const h3 = findCuratedModel('h3-developer-t2v');
  const rate = h3 && quoteModelGenerationCostUsd(h3, { durationSec: 1, resolution: '720p' });
  const shot = h3 && quoteModelGenerationCostUsd(h3, { durationSec: 5, resolution: '720p' });

  return (
    <div className="otv-modal-backdrop" onClick={closeModal} data-testid="pricing-modal">
      <div className="otv-modal otv-modal-membership" onClick={(e) => e.stopPropagation()}>
        <div className="otv-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--od-space-8)' }}>
            <RiPriceTagLine size={16} style={{ color: 'var(--otv-member-ink)' }} />
            <h2 className="otv-modal-title">{t.modals.pricingTitle}</h2>
          </div>
          <Button variant="plain"
            type="button"
            className="otv-icon-btn"
            onClick={closeModal}
            aria-label={t.app.close}
          >
            <RiCloseLine size={16} />
          </Button>
        </div>

        <div className="otv-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--od-space-18)' }}>
          {/* Video pricing example */}
          <section className="otv-member-pass">
            <div className="otv-member-pass-top">
              <div style={{ minWidth: 0 }}>
                <div className="otv-member-eyebrow">
                  <RiBarChartLine size={12} />
                  <span>OpenDesign TV</span>
                </div>
                <h3 className="otv-member-pass-title">
                  {isZh
                    ? '生成一段视频要花多少钱？'
                    : 'How much does a video cost?'}
                </h3>
                <p className="otv-member-pass-desc">
                  {isZh
                    ? '以 MiniMax H3 Developer 生成 720p 视频为例。下面的估算只包含视频生成费用，不含图片和配音。'
                    : 'This example uses MiniMax H3 Developer at 720p. Estimates cover video generation only, excluding images and voiceovers.'}
                </p>
              </div>

              <span className="otv-member-status-pill">
                <RiPriceTagLine size={12} style={{ color: 'var(--otv-pass-gold)' }} />
                <span>
                  {copy.current(signedIn ? memberLabel : copy.local)}
                </span>
              </span>
            </div>

            <div className="otv-member-pass-metrics">
              <div className="otv-member-pass-metric">
                <span className="otv-member-pass-metric-val">{rate ? `$${rate} /s` : '—'}</span>
                <span className="otv-member-pass-metric-label">
                  {isZh ? '每秒参考价' : 'Rate per second'}
                </span>
              </div>
              <div className="otv-member-pass-metric">
                <span className="otv-member-pass-metric-val">{shot ? `~$${shot.toFixed(3)}` : '—'}</span>
                <span className="otv-member-pass-metric-label">
                  {isZh ? '生成 5 秒视频' : 'One 5-second video'}
                </span>
              </div>
              <div className="otv-member-pass-metric">
                <span className="otv-member-pass-metric-val">{shot ? `~$${(shot * 12).toFixed(2)}` : '—'}</span>
                <span className="otv-member-pass-metric-label">
                  {copy.estimate}
                </span>
              </div>
            </div>
          </section>

          {/* Local keys and cloud billing */}
          <section className="otv-plan-grid">
            <div className="otv-plan-card">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--od-space-14)' }}>
                <div className="otv-plan-head">
                  <div className="otv-plan-title-row">
                    <span className="otv-plan-name">
                      {isZh ? '使用自己的密钥' : 'Use your own key'}
                    </span>
                    <span className="otv-plan-tag">
                      {isZh ? '本地工具免费' : 'Free local tools'}
                    </span>
                  </div>
                  <p className="otv-plan-desc">
                    {isZh
                      ? '用自己的 API 密钥连接模型。生成费用由对应的服务商收取。'
                      : 'Connect with your own API key. Your provider bills you for generation.'}
                  </p>
                </div>

                <ul className="otv-plan-perks">
                  <li>
                    <RiCheckLine size={14} className="otv-plan-perk-icon" />
                    <span>{isZh ? '无限画布、故事板分镜与本地成片导出' : 'Unlimited canvases, storyboards & local video export'}</span>
                  </li>
                  <li>
                    <RiCheckLine size={14} className="otv-plan-perk-icon" />
                    <span>{isZh ? '可连接多个模型服务商' : 'Connect to multiple model providers'}</span>
                  </li>
                  <li>
                    <RiCheckLine size={14} className="otv-plan-perk-icon" />
                    <span>{isZh ? '项目保存在本机，可与外部工具协作' : 'Live local folder sync & external creative agent workflow'}</span>
                  </li>
                </ul>
              </div>

              <Button
                variant="plain"
                type="button"
                className="otv-btn otv-plan-cta otv-plan-cta--secondary"
                onClick={() => openModal('settings', 'models')}
              >
                {isZh ? '配置我的模型密钥' : 'Configure Model Keys'}
              </Button>
            </div>

            <div className="otv-plan-card otv-plan-card--featured" data-testid="pricing-opendesign-card">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--od-space-14)' }}>
                <div className="otv-plan-head">
                  <div className="otv-plan-title-row">
                    <span className="otv-plan-name">OpenDesign Cloud</span>
                    <span className="otv-plan-tag otv-plan-tag--member">
                      <RiBarChartLine size={11} />
                      <span>{isZh ? '云端生成' : 'Cloud generation'}</span>
                    </span>
                  </div>
                  <p className="otv-plan-desc">
                    {copy.description}
                  </p>
                </div>

                <ul className="otv-plan-perks">
                  <li>
                    <RiCheckLine size={14} className="otv-plan-perk-icon" />
                    <span>{copy.perk}</span>
                  </li>
                  <li>
                    <RiCheckLine size={14} className="otv-plan-perk-icon" />
                    <span>{isZh ? '使用云端模型时，费用计入当前工作区' : 'Check which workspace will be billed'}</span>
                  </li>
                  <li>
                    <RiCheckLine size={14} className="otv-plan-perk-icon" />
                    <span>{isZh ? '也可切换到自己的密钥' : 'Mix cloud models with your local keys anytime'}</span>
                  </li>
                </ul>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--od-space-8)' }}>
                {signedIn ? (
                  <>
                    {accountStatus?.workspaceConfirmationRequired ? <ConfirmBillingWorkspace /> : (
                      <p className="otv-plan-desc">
                        {workspace ? t.app.verifyBillingWorkspace(workspace.workspaceName)
                          : !expired && accountStatus?.personalWithoutWorkspace ? t.app.verifyPersonalBilling : t.app.selectBillingWorkspace}
                      </p>
                    )}
                    <AttributedOutboundLink
                      targetKind="billing_plan"
                      hookId="pricing_modal_upgrade"
                      area="pricing_modal"
                      element="open_upgrade"
                      recommendedPlan="plus"
                      variant="primary"
                      size="lg"
                      testId="pricing-modal-upgrade-link"
                      icon={<RiArrowRightUpLine size={13} aria-hidden="true" />}
                    >
                      <span>{isMember ? copy.manage : copy.upgrade}</span>
                    </AttributedOutboundLink>
                    <AttributedOutboundLink
                      targetKind="billing_recharge"
                      hookId="pricing_modal_recharge"
                      area="pricing_modal"
                      element="open_recharge"
                      variant="secondary"
                      size="lg"
                      testId="pricing-modal-recharge-link"
                      icon={<RiArrowRightUpLine size={13} aria-hidden="true" />}
                    >
                      <span>{isZh ? '充值余额' : 'Top up balance'}</span>
                    </AttributedOutboundLink>
                  </>
                ) : (
                  <>
                    <Button
                      type="button"
                      variant="primary"
                      size="lg"
                      data-testid="pricing-modal-signin-btn"
                      icon={<RiLoginBoxLine size={13} aria-hidden="true" />}
                      onClick={() => void loginOpenDesign({ hookId: 'pricing_modal_signin' })}
                    >
                      <span>{isZh ? '登录 OpenDesign' : 'Sign in to OpenDesign Cloud'}</span>
                    </Button>
                    <AttributedOutboundLink
                      targetKind="pricing"
                      hookId="pricing_modal_plans"
                      area="pricing_modal"
                      element="open_pricing"
                      recommendedPlan="plus"
                      variant="secondary"
                      size="lg"
                      testId="pricing-modal-plans-link"
                      icon={<RiArrowRightUpLine size={13} aria-hidden="true" />}
                    >
                      <span>{isZh ? '查看官网定价' : 'View pricing'}</span>
                    </AttributedOutboundLink>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Clean Editorial Benchmark Table */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 'var(--od-space-10)' }}>
            <div className="otv-section-head">
              <h3 className="otv-section-title">
                {isZh ? '视频模型参考价' : 'Video model rates'}
              </h3>
              <span className="otv-section-meta">
                {isZh
                  ? `对比 Seedance 2.5 ($${FLAGSHIP_VIDEO_BENCHMARK_USD_PER_SEC}/s)`
                  : `Compared with Seedance 2.5 ($${FLAGSHIP_VIDEO_BENCHMARK_USD_PER_SEC}/s)`}
              </span>
            </div>

            <div className="otv-editorial-table">
              <div className="otv-editorial-row otv-editorial-row--head">
                <span>{isZh ? '模型' : 'Model'}</span>
                <span>{isZh ? '适用场景' : 'Best For'}</span>
                <span style={{ textAlign: 'right' }}>{isZh ? '单价' : 'Rate'}</span>
                <span style={{ textAlign: 'right', minWidth: 58 }}>{isZh ? '节省' : 'Savings'}</span>
              </div>

              {budgetVideos.map((m) => {
                const savingPct = m.priceUsd
                  ? Math.round((1 - m.priceUsd / FLAGSHIP_VIDEO_BENCHMARK_USD_PER_SEC) * 100)
                  : null;
                return (
                  <div key={m.id} className="otv-editorial-row" title={m.id}>
                    <span className="otv-editorial-model-name">{m.displayName}</span>
                    <span className="otv-editorial-model-tag">
                      {formatVideoModeLabel(m.supportedModes, isZh)}
                    </span>
                    <span className="otv-editorial-price">{m.priceLabel}</span>
                    <span className="otv-editorial-saving">
                      {savingPct !== null ? (isZh ? `省 ${savingPct}%` : `-${savingPct}%`) : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
