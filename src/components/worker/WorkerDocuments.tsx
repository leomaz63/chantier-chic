import React from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { FileText, ExternalLink, FileDown } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

/** Documents (liens + plans) du chantier sélectionné — lecture seule. */
const WorkerDocuments: React.FC<{ chantierId: string }> = ({ chantierId }) => {
  const { t } = useLanguage();

  const { data: links } = useQuery({
    queryKey: ['worker-site-links', chantierId],
    queryFn: async () => {
      const { data } = await supabase.from('site_links').select('*').eq('chantier_id', chantierId).order('created_at');
      return data || [];
    },
    enabled: !!chantierId,
  });

  const { data: plans } = useQuery({
    queryKey: ['worker-site-plans', chantierId],
    queryFn: async () => {
      const { data } = await supabase.from('site_plans').select('*').eq('chantier_id', chantierId).order('created_at', { ascending: false });
      return data || [];
    },
    enabled: !!chantierId,
  });

  const openPlan = async (filePath: string) => {
    const { data, error } = await supabase.storage.from('site-plans').createSignedUrl(filePath, 3600);
    if (error || !data?.signedUrl) { toast.error(error?.message || 'Erreur'); return; }
    window.open(data.signedUrl, '_blank');
  };

  const hasContent = (links && links.length > 0) || (plans && plans.length > 0);
  if (!hasContent) return null;

  return (
    <Card className="glass-card border-0 shadow-medium">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
            <FileText className="w-4 h-4 text-primary" />
          </div>
          {t('docs.documents')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {(plans || []).map((p: { id: string; label: string; file_path: string; created_at: string }, i: number) => (
          <button
            key={p.id}
            onClick={() => openPlan(p.file_path)}
            className={`w-full flex items-center justify-between py-2.5 px-3 rounded-xl text-sm gap-2 text-left ${i === 0 ? 'bg-primary/10' : 'bg-muted/50'}`}
          >
            <span className="font-medium flex items-center gap-1.5 truncate">
              <FileDown className="w-4 h-4 shrink-0 text-primary" />
              <span className="truncate">{p.label}</span>
              {i === 0 && <Badge className="rounded-lg text-[10px] bg-primary/15 text-primary border-0">{t('docs.latest')}</Badge>}
            </span>
            <span className="text-xs text-muted-foreground shrink-0">{format(new Date(p.created_at), 'dd/MM/yy')}</span>
          </button>
        ))}
        {(links || []).map((l: { id: string; label: string; url: string }) => (
          <a
            key={l.id}
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 py-2.5 px-3 rounded-xl bg-muted/50 text-sm font-medium text-primary"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            <span className="truncate">{l.label}</span>
          </a>
        ))}
      </CardContent>
    </Card>
  );
};

export default WorkerDocuments;
