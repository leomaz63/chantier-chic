import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';

export const LanguageToggle = () => {
  const { lang, setLang } = useLanguage();

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setLang(lang === 'fr' ? 'ro' : 'fr')}
      className="font-semibold tracking-wide"
    >
      {lang === 'fr' ? '🇷🇴 RO' : '🇫🇷 FR'}
    </Button>
  );
};
