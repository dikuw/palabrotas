import React from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { useTranslation } from 'react-i18next';
import logo from '../../logo.svg';

const Page = styled.div`
  width: 100%;
  max-width: 800px;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 2.5rem;

  @media (min-width: 768px) {
    padding: 2rem 1.5rem 4rem;
    gap: 3rem;
  }
`;

const Section = styled.section`
  background: white;
  border: 1px solid #000;
  border-radius: 9px;
  padding: 1.5rem 1.25rem;

  @media (min-width: 768px) {
    padding: 2rem;
  }
`;

const HeroLogo = styled.img`
  display: block;
  width: min(280px, 70%);
  margin: 0 auto 1.25rem;
`;

const Headline = styled.h1`
  font-size: clamp(1.6rem, 5vw, 2.25rem);
  line-height: 1.25;
  color: var(--text, #0d0d0d);
  text-align: center;
  margin: 0 0 0.85rem;
`;

const Subheadline = styled.p`
  font-size: clamp(1rem, 2.5vw, 1.15rem);
  line-height: 1.5;
  color: var(--darkGrey);
  text-align: center;
  margin: 0 0 1.5rem;
`;

const CtaButton = styled(Link)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  max-width: 420px;
  margin: 0 auto;
  padding: 12px 18px;
  border-radius: 24px;
  border: none;
  background-color: var(--primary);
  color: white;
  font-size: 1rem;
  font-weight: bold;
  text-align: center;
  text-decoration: none;
  cursor: pointer;

  &:hover,
  &:focus {
    color: white;
    text-decoration: none;
    opacity: 0.95;
  }
`;

const CtaWrap = styled.div`
  display: flex;
  justify-content: center;
`;

const SectionTitle = styled.h2`
  font-size: 1.35rem;
  color: var(--primary);
  margin: 0 0 1rem;
  text-align: center;
`;

const FeatureList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

const FeatureItem = styled.li`
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  font-size: 1rem;
  line-height: 1.45;
  color: #222;
`;

const FeatureIcon = styled.span`
  flex-shrink: 0;
  font-size: 1.25rem;
  line-height: 1.3;
`;

const TrustText = styled.p`
  margin: 0 0 0.85rem;
  font-size: 1rem;
  line-height: 1.5;
  color: #222;
  text-align: center;

  &:last-child {
    margin-bottom: 0;
  }
`;

const PricingGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr;
  gap: 1rem;

  @media (min-width: 640px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const PriceCard = styled.div`
  border: 1px solid var(--lightGrey);
  border-radius: 9px;
  padding: 1.25rem;
  background: var(--fondo, #eff0f3);
`;

const PriceTitle = styled.h3`
  margin: 0 0 0.5rem;
  font-size: 1.15rem;
  color: var(--primary);
`;

const PriceBody = styled.p`
  margin: 0;
  font-size: 0.98rem;
  line-height: 1.45;
  color: #222;
`;

const HOW_IT_WORKS = [
  {
    icon: '📚',
    text: '101 curated lessons — organized thematically, from greetings to idiomatic phrases',
  },
  {
    icon: '🔁',
    text: "Spaced repetition — cards come back right when you're about to forget them",
  },
  {
    icon: '🔊',
    text: 'Native audio — every phrase includes pronunciation',
  },
  {
    icon: '✍️',
    text: 'Create your own flashcards — shared with the community, upvoted/downvoted for quality',
  },
];

export default function Landing() {
  const { t } = useTranslation();

  return (
    <Page>
      <Section aria-labelledby="landing-hero-heading">
        <Headline id="landing-hero-heading">
          {t('Real Spanish Learning with Integrated Flashcards')}
        </Headline>
        <Subheadline>
          {t(
            '101 lessons, spaced repetition, and native audio — plus real phrases from a community of learners.'
          )}
        </Subheadline>
        <CtaWrap>
          <CtaButton to="/course?lesson=1">
            {t('Start Lesson 1 — Free, No Signup')}
          </CtaButton>
        </CtaWrap>
      </Section>

      <Section aria-labelledby="landing-how-heading">
        <SectionTitle id="landing-how-heading">{t('How It Works')}</SectionTitle>
        <FeatureList>
          {HOW_IT_WORKS.map((item) => (
            <FeatureItem key={item.text}>
              <FeatureIcon aria-hidden="true">{item.icon}</FeatureIcon>
              <span>{t(item.text)}</span>
            </FeatureItem>
          ))}
        </FeatureList>
      </Section>

      <Section aria-labelledby="landing-trust-heading">
        <SectionTitle id="landing-trust-heading">{t('About the Course')}</SectionTitle>
        <TrustText>
          {t(
            'Free lessons reviewed by a native Colombian Spanish speaker for natural phrasing.'
          )}
        </TrustText>
        <TrustText>
          {t(
            "Course reflects Latin American Spanish (Colombian usage) — a note if you're studying for Spain or another region specifically."
          )}
        </TrustText>
      </Section>

      <Section aria-labelledby="landing-pricing-heading">
        <SectionTitle id="landing-pricing-heading">{t('Pricing')}</SectionTitle>
        <PricingGrid>
          <PriceCard>
            <PriceTitle>{t('Free')}</PriceTitle>
            <PriceBody>
              {t(
                'Lessons 1–15, full functionality (flashcards, audio, spaced repetition)'
              )}
            </PriceBody>
          </PriceCard>
          <PriceCard>
            <PriceTitle>{t('Pro')}</PriceTitle>
            <PriceBody>
              {t(
                '$6/month or $50/year — full access to all 101 lessons + unlimited custom flashcards'
              )}
            </PriceBody>
          </PriceCard>
        </PricingGrid>
      </Section>

      <Section aria-labelledby="landing-final-cta-heading">
        <SectionTitle id="landing-final-cta-heading">
          {t('Ready to start?')}
        </SectionTitle>
        <CtaWrap>
          <CtaButton to="/course?lesson=1">
            {t('Start Lesson 1 — Free, No Signup')}
          </CtaButton>
        </CtaWrap>
      </Section>
    </Page>
  );
}
