import RiBarChartLine from 'open-design-ui/icons/bar-chart-line';
import { ConfirmBillingWorkspace } from '../common/ConfirmBillingWorkspace';
import RiArrowRightUpLine from 'open-design-ui/icons/arrow-right-up-line';
import RiCloseLine from 'open-design-ui/icons/close-line';
import RiLoginBoxLine from 'open-design-ui/icons/login-box-line';
import RiPriceTagLine from 'open-design-ui/icons/price-tag-line';
import type { ModelDescriptor } from '@shared/types';
import { useMediaQuote } from '../common/useMediaQuote';
import { membership } from '../../i18n/membership';
import { formatPlanTierLabel, pendingPlanLabel } from '../../utils/accountBilling';
import { isPaidMultimodalPlan } from '../../utils/monetization';
import { planLabel, useAppStore } from '../../store/useAppStore';
import { useI18n } from '../../store/useI18n';
import { Button } from 'open-design-ui/button';
import { AttributedOutboundLink } from '../common/AttributedOutboundLink';

const featuredVideos = [
  [/seedance-2[.-]5(?!-flash)/, 'Seedance 2.5'],
  [/kling-4[.-]5/, 'Kling 4.5'],
  [/magi-2$/, 'MAGI-2'],
  [/happywan$/, 'HappyWan'],
  [/seedance-2[.-]5-flash/, 'Seedance 2.5 Flash'],
] as const;

function VideoQuote({ model, scope, isZh }: { model: ModelDescriptor; scope: string; isZh: boolean }) {
  const caps = model.capabilities;
  const resolution = caps?.defaultResolution ?? caps?.resolutions?.[0] ?? model.defaultParams?.resolution;
  const duration = caps?.durations?.includes(5) ? 5 : caps?.defaultDuration ?? caps?.durations?.[0] ?? 5;
  const aspectRatio = caps?.defaultAspectRatio ?? caps?.aspectRatios?.[0] ?? '16:9';
  const body = typeof resolution === 'string' && resolution
    ? JSON.stringify({ model: model.id, resolution, duration, aspectRatio, generateAudio: false })
    : undefined;
  const cost = useMediaQuote(scope, body);
  const name = featuredVideos.find(([pattern]) => pattern.test(model.id))?.[1] ?? model.displayName;
  return (
    <div className="otv-editorial-row">
      <span className="otv-editorial-model-name" title={name}>{name}</span>
      <span>{resolution || '—'} · {duration}{isZh ? ' 秒' : 's'}</span>
      <span className="otv-editorial-price">{cost ? '$' + cost : '—'}</span>
    </div>
  );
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

  const models = useAppStore(s => s.models);
  const status = useAppStore(s => s.modelsStatus);
  const expired = useAppStore(s => s.sessionExpired);
  const workspace = !expired && accountStatus?.activeWorkspace;
  const signedIn = accountStatus?.signedIn;
  const tier = useAppStore(planLabel);
  const plan = expired || accountStatus?.workspaceConfirmationRequired ? undefined : tier;
  const isMember = signedIn && isPaidMultimodalPlan(plan);
  const memberLabel = formatPlanTierLabel(plan, isZh) ?? pendingPlanLabel(isZh);
  const scope = workspace && signedIn && !accountStatus?.workspaceConfirmationRequired
    ? accountStatus?.accountScope : undefined;
  const rank = (m: ModelDescriptor) => {
    const index = featuredVideos.findIndex(([pattern]) => pattern.test(m.id));
    return index < 0 ? featuredVideos.length : index;
  };
  const videos = models.filter(m => m.providerKind === 'opendesign-account' && m.modality === 'video'
    && m.available !== false && (!m.supportedModes?.length || m.supportedModes.includes('text-to-video')))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 5);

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
          <section>
            <div className="otv-section-head">
              <h3 className="otv-section-title">{isZh ? '文生视频参考价' : 'Text-to-video rates'}</h3>
              <span className="otv-member-status-pill">{copy.current(signedIn ? memberLabel : copy.local)}</span>
            </div>
            {!scope || status !== 'ready' || !videos.length ? (
              <p className="otv-plan-desc">
                {!signedIn || expired ? (isZh ? '登录后查看报价。' : 'Sign in to see prices.')
                  : !scope ? t.app.selectBillingWorkspace
                  : status === 'loading' ? (isZh ? '正在获取报价…' : 'Loading prices…')
                  : (isZh ? '当前工作区暂无视频报价。' : 'No video prices available for this workspace.')}
              </p>
            ) : (
              <div className="otv-editorial-table">
                <div className="otv-editorial-row otv-editorial-row--head">
                  <span>{isZh ? '模型' : 'Model'}</span>
                  <span>{isZh ? '规格' : 'Settings'}</span>
                  <span style={{ textAlign: 'right' }}>{isZh ? '每条预估费用 (USD)' : 'Est. per clip (USD)'}</span>
                </div>
                {videos.map(model => <VideoQuote key={model.id} model={model} scope={scope} isZh={isZh} />)}
              </div>
            )}
          </section>

          {/* Local keys and cloud billing */}
          <section className="otv-plan-grid">
            <div className="otv-plan-card">
              <div className="otv-plan-head">
                <div className="otv-plan-title-row">
                  <span className="otv-plan-name">
                    {isZh ? '自备 API 密钥' : 'Your API key'}
                  </span>
                  <span className="otv-plan-tag">
                    {isZh ? '本地工具免费' : 'Free local tools'}
                  </span>
                </div>
                <p className="otv-plan-desc">
                  {isZh
                    ? '生成费用由模型服务商收取。'
                    : 'Your provider bills you directly.'}
                </p>
              </div>

              <Button
                variant="plain"
                type="button"
                className="otv-btn otv-plan-cta otv-plan-cta--secondary"
                onClick={() => openModal('settings', 'models')}
              >
                {isZh ? '设置密钥' : 'Set up API key'}
              </Button>
            </div>

            <div className="otv-plan-card otv-plan-card--featured" data-testid="pricing-opendesign-card">
              <div className="otv-plan-head">
                <div className="otv-plan-title-row">
                  <span className="otv-plan-name">OpenDesign Cloud</span>
                  <span className="otv-plan-tag otv-plan-tag--member">
                    <RiBarChartLine size={11} />
                    <span>{isZh ? '云端生成' : 'Cloud generation'}</span>
                  </span>
                </div>
                {signedIn && accountStatus?.workspaceConfirmationRequired ? <ConfirmBillingWorkspace /> : (
                  <p className="otv-plan-desc" style={{ overflowWrap: 'anywhere' }}>
                    {workspace ? (isZh ? `费用计入「${workspace.workspaceName}」。` : `Billed to “${workspace.workspaceName}”.`)
                      : !signedIn ? (isZh ? '登录即可使用，无需密钥。' : 'Sign in to use cloud models without a key.')
                      : !expired && accountStatus?.personalWithoutWorkspace ? t.app.verifyPersonalBilling : t.app.selectBillingWorkspace}
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--od-space-8)' }}>
                {signedIn ? (
                  <>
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
                      <span>{isZh ? '充值' : 'Top up'}</span>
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
                      <span>{isZh ? '登录 OpenDesign' : 'Sign in'}</span>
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

        </div>
      </div>
    </div>
  );
}
