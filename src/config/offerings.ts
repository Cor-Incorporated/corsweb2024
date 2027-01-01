import { getLocalizedUrl, getTranslations, type Locale } from '../utils/i18n';
import { getServicePage, getServiceUrl } from './services';
import { getGriftUrl } from './site';

// ヘッダー・フッター・本文で同じ分類、順序、名前、行き先を使う。
// SERVICE_PAGES は詳細ページの定義。調査と本番導入は内製化支援の工程。
export function getOfferingGroups(locale: Locale, source: string) {
  const { nav, offerings: o, homeJourney } = getTranslations(locale);
  const url = (path: string) => getLocalizedUrl(path, locale);
  const consulting = getServiceUrl(getServicePage('serviceAiDev'), locale);
  const link = (id: string, name: string, description: string, href: string, isExternal = false) =>
    ({ id, name, description, href, isExternal });

  return [
    {
      id: 'services', title: o.services,
      links: [
        link('consulting', nav.serviceAiDev, o.consulting.description, consulting),
        link('development', o.development.name, o.development.description, consulting + '/#development'),
        link('internal-ai', o.internalAi.name, o.internalAi.description, consulting + '/#internal-ai'),
        link('training', o.training.name, o.training.description, url('/works/ai-training-and-advisory/')),
      ],
    },
    {
      id: 'products', title: o.products,
      links: [
        link('grift', nav.grift, o.grift.description, getGriftUrl(locale === 'en' ? '/en/' : '/', { intent: 'grift-team-beta', source }), true),
        link('smart-glasses', o.glasses.name, o.glasses.description, url('/company/#smart-glasses')),
      ],
    },
    {
      id: 'process', title: o.process,
      links: [
        link('assessment', nav.serviceAssessment, homeJourney.steps[0].body, getServiceUrl(getServicePage('serviceAssessment'), locale)),
        link('deployment', nav.serviceLocalLlm, homeJourney.steps[1].body, getServiceUrl(getServicePage('serviceLocalLlm'), locale)),
        link('handover', o.handover.name, homeJourney.steps[2].body, consulting + '/#handover'),
      ],
    },
  ] as const;
}
