import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import type { Lang } from '@/i18n/translations';

const langCycle: Lang[] = ['fr', 'ro', 'ru'];
const langLabels: Record<Lang, string> = {
  fr: '🇫🇷 FR',
  ro: '🇷🇴 RO',
  ru: '🇷🇺 RU',
};

export const LanguageToggle = () => {
  const { lang, setLang } = useLanguage();

  const nextLang = () => {
    const idx = langCycle.indexOf(lang);
    return langCycle[(idx + 1) % langCycle.length];
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setLang(nextLang())}
      className="font-semibold tracking-wide"
    >
      {langLabels[lang]}
    </Button>
  );
};
