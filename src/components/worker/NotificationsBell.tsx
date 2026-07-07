import React from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Bell } from 'lucide-react';
import { format } from 'date-fns';
import type { TranslationKey } from '@/i18n/translations';

/**
 * Notifications in-app : solution d'attente avant l'intégration WhatsApp
 * Business (V2). Les titres stockés en base sont des clés i18n (notif.*)
 * pour rester multilingues.
 */
const NotificationsBell: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const { data: notifications } = useQuery({
    queryKey: ['notifications', user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('notifications')
        .select('*, chantiers(name)')
        .order('created_at', { ascending: false })
        .limit(20);
      return data || [];
    },
    enabled: !!user?.id,
    refetchInterval: 60_000,
  });

  const markAllRead = useMutation({
    mutationFn: async () => {
      const unreadIds = (notifications || []).filter((n: { read_at: string | null }) => !n.read_at).map((n: { id: string }) => n.id);
      if (unreadIds.length === 0) return;
      const { error } = await supabase
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .in('id', unreadIds);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const unreadCount = (notifications || []).filter((n: { read_at: string | null }) => !n.read_at).length;

  const renderTitle = (title: string) =>
    title.startsWith('notif.') ? t(title as TranslationKey) : title;

  return (
    <Popover onOpenChange={(open) => { if (open && unreadCount > 0) markAllRead.mutate(); }}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative text-accent-foreground/70 hover:text-accent-foreground hover:bg-accent-foreground/10 rounded-xl"
          aria-label={t('notif.notifications')}
        >
          <Bell className="w-5 h-5" />
          {unreadCount > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-2">
        <p className="font-semibold text-sm px-2 py-1.5">{t('notif.notifications')}</p>
        <div className="space-y-1 max-h-80 overflow-y-auto">
          {(notifications || []).map((n: { id: string; title: string; body: string | null; created_at: string; read_at: string | null; chantiers?: { name: string } | null }) => (
            <div key={n.id} className={`px-2 py-2 rounded-lg text-sm ${n.read_at ? '' : 'bg-primary/5'}`}>
              <p className="font-medium">{renderTitle(n.title)}</p>
              {n.body && <p className="text-muted-foreground text-xs mt-0.5">{n.body}</p>}
              <p className="text-[10px] text-muted-foreground mt-1">
                {n.chantiers?.name ? `${n.chantiers.name} — ` : ''}{format(new Date(n.created_at), 'dd/MM HH:mm')}
              </p>
            </div>
          ))}
          {(notifications || []).length === 0 && (
            <p className="text-muted-foreground text-sm text-center py-6">{t('notif.empty')}</p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default NotificationsBell;
