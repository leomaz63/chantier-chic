import React, { useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { Image, MessageSquare } from 'lucide-react';
import { format } from 'date-fns';

const AdminPhotoFeed: React.FC = () => {
  const { t } = useLanguage();
  const [selectedChantier, setSelectedChantier] = useState<string>('all');

  const { data: chantiers } = useQuery({
    queryKey: ['chantiers-all'],
    queryFn: async () => {
      const { data } = await supabase.from('chantiers').select('*').order('name');
      return data || [];
    },
  });

  const { data: photos } = useQuery({
    queryKey: ['site-photos', selectedChantier],
    queryFn: async () => {
      let query = supabase.from('site_photos').select('*, workers(name), chantiers(name)').order('created_at', { ascending: false }).limit(50);
      if (selectedChantier !== 'all') {
        query = query.eq('chantier_id', selectedChantier);
      }
      const { data } = await query;
      return data || [];
    },
  });

  const { data: messages } = useQuery({
    queryKey: ['site-messages', selectedChantier],
    queryFn: async () => {
      let query = supabase.from('site_messages').select('*, workers(name), chantiers(name)').order('created_at', { ascending: false }).limit(50);
      if (selectedChantier !== 'all') {
        query = query.eq('chantier_id', selectedChantier);
      }
      const { data } = await query;
      return data || [];
    },
  });

  return (
    <div className="space-y-4">
      <Select value={selectedChantier} onValueChange={setSelectedChantier}>
        <SelectTrigger className="w-[250px]">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">{t('common.sites')} — {t('common.total')}</SelectItem>
          {chantiers?.map((c) => (
            <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      {/* Messages */}
      <div>
        <h3 className="text-lg font-bold text-foreground mb-3 flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-primary" />
          {t('admin.messages')}
        </h3>
        {messages && messages.length > 0 ? (
          <div className="space-y-2">
            {messages.map((m: any) => (
              <Card key={m.id}>
                <CardContent className="py-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-foreground text-sm">{m.workers?.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {m.chantiers?.name} · {format(new Date(m.created_at), 'dd/MM/yyyy HH:mm')}
                    </span>
                  </div>
                  <p className="text-sm text-foreground">{m.message}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-center py-4">{t('admin.noMessages')}</p>
        )}
      </div>

      {/* Photos */}
      <div>
        <h3 className="text-lg font-bold text-foreground mb-3 flex items-center gap-2">
          <Image className="w-5 h-5 text-primary" />
          {t('admin.photos')}
        </h3>
        {photos && photos.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {photos.map((p: any) => (
              <Card key={p.id} className="overflow-hidden">
                <img src={p.photo_url} alt="" className="w-full h-40 object-cover" />
                <CardContent className="py-2 px-3">
                  <p className="text-xs font-semibold text-foreground">{p.workers?.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.chantiers?.name} · {format(new Date(p.created_at), 'dd/MM HH:mm')}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-center py-4">{t('admin.noPhotos')}</p>
        )}
      </div>
    </div>
  );
};

export default AdminPhotoFeed;
