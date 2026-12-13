import React from 'react';
import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowRight, Bus, MapPin, Navigation, ShieldCheck, Ticket } from 'lucide-react';
import { Link } from '@/i18n/routing';

export async function generateMetadata({
  params
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const t = await getTranslations({ locale, namespace: 'static' });
  return {
    title: `${t('aboutTitle')} — Manzil منزل`,
    description: t('aboutBody'),
    alternates: {
      canonical: locale === 'ur' ? `${siteUrl}/ur/about` : `${siteUrl}/about`,
      languages: { en: `${siteUrl}/about`, ur: `${siteUrl}/ur/about` }
    }
  };
}

export default async function AboutPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('static');
  const tHome = await getTranslations('home');

  const intentCards = [
    {
      title: tHome('intentPlanTitle'),
      desc: tHome('intentPlanDesc'),
      action: tHome('intentPlanAction'),
      tag: tHome('intentPlanTag'),
      href: '/plan',
      Icon: Navigation,
      iconBg: 'bg-sky-50 text-[#0476af]',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(14, 165, 233, 0.14), transparent 70%)'
    },
    {
      title: tHome('intentRoutesTitle'),
      desc: tHome('intentRoutesDesc'),
      action: tHome('intentRoutesAction'),
      tag: tHome('intentRoutesTag'),
      href: '/routes',
      Icon: Bus,
      iconBg: 'bg-indigo-50 text-indigo-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(99, 102, 241, 0.14), transparent 70%)'
    },
    {
      title: tHome('intentPinkTitle'),
      desc: tHome('intentPinkDesc'),
      action: tHome('intentPinkAction'),
      tag: tHome('intentPinkTag'),
      href: '/routes?womenOnly=true',
      Icon: ShieldCheck,
      iconBg: 'bg-pink-50 text-pink-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(236, 72, 153, 0.14), transparent 70%)'
    },
    {
      title: tHome('intentAreasTitle'),
      desc: tHome('intentAreasDesc'),
      action: tHome('intentAreasAction'),
      tag: tHome('intentAreasTag'),
      href: '/areas',
      Icon: MapPin,
      iconBg: 'bg-emerald-50 text-emerald-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(16, 185, 129, 0.14), transparent 70%)'
    },
    {
      title: tHome('intentFaresTitle'),
      desc: tHome('intentFaresDesc'),
      action: tHome('intentFaresAction'),
      tag: tHome('intentFaresTag'),
      href: '/fares',
      Icon: Ticket,
      iconBg: 'bg-amber-50 text-amber-600',
      wash: 'radial-gradient(240px 180px at 100% 0%, rgba(245, 158, 11, 0.16), transparent 70%)'
    }
  ];

  return (
    <div className="mx-auto max-w-[1280px] space-y-12 px-4 py-10 sm:px-6 lg:px-8">
      {/* About Overview Card */}
      <div
        className="card-clean space-y-4 p-7 sm:p-10"
        style={{
          backgroundImage:
            'radial-gradient(480px 240px at 100% 0%, rgba(4, 118, 175, 0.08), transparent 70%)'
        }}
      >
        <p className="font-mono-eyebrow text-[#0476af]">{tHome('startHereEyebrow')}</p>
        <h1 className="font-heading text-3xl font-bold tracking-tight text-[#0f131a] sm:text-4xl">
          {t('aboutTitle')}
        </h1>
        <p className="max-w-3xl text-base leading-relaxed text-[#5a6272]">{t('aboutBody')}</p>
        <p className="text-xs text-[#5a6272]">{t('aboutDataSource')}</p>
      </div>

      {/* 5 Pastel-Wash Feature / Intent Cards (Moved from Homepage) */}
      <section className="space-y-6">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {intentCards.map((card) => {
            const Icon = card.Icon;
            return (
              <Link
                key={card.title}
                href={card.href}
                style={{ backgroundImage: card.wash }}
                className="card-clean group flex flex-col justify-between p-6"
              >
                <div className="space-y-4">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${card.iconBg}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="font-heading text-xl font-bold text-[#0f131a]">
                      {card.title}
                    </h2>
                    <p className="text-sm leading-relaxed text-[#5a6272]">{card.desc}</p>
                  </div>
                </div>

                <div className="mt-6 flex items-center justify-between border-t border-[#e0e5eb]/80 pt-4">
                  <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0476af] transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5">
                    <span>{card.action}</span>
                    <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </span>
                  <span className="font-mono-eyebrow text-[10px] text-[#5a6272]">
                    {card.tag}
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
