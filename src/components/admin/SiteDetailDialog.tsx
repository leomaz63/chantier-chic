import React, { useRef, useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Users, FileText, ListChecks, Link2, Upload, Trash2, ExternalLink, FileDown } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

interface Props {
  chantier: { id: string; name: string } | null;
  onClose: () => void;
}

const PRIORITY_STYLES: Record<number, string> = {
  1: 'bg-destructive/10 text-destructive border-0',
  2: 'bg-warning/10 text-warning border-0',
  3: 'bg-muted text-muted-foreground border-0',
};

const SiteDetailDialog: React.FC<Props> = ({ chantier, onClose }) => {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const chantierId = chantier?.id;

  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [planLabel, setPlanLabel] = useState('');
  const [devisText, setDevisText] = useState('');
  const planInputRef = useRef<HTMLInputElement>(null);

  const { data: workers } = useQuery({
    queryKey: ['workers-active'],
    queryFn: async () => {
      const { data } = await supabase.from('workers').select('*').eq('is_active', true).order('name');
      return data || [];
    },
    enabled: !!chantierId,
  });

  const { data: assignments } = useQuery({
    queryKey: ['chantier-workers', chantierId],
    queryFn: async () => {
      const { data } = await supabase.from('chantier_workers').select('*').eq('chantier_id', chantierId!);
      return data || [];
    },
    enabled: !!chantierId,
  });

  const { data: links } = useQuery({
    queryKey: ['site-links', chantierId],
    queryFn: async () => {
      const { data } = await supabase.from('site_links').select('*').eq('chantier_id', chantierId!).order('created_at');
      return data || [];
    },
    enabled: !!chantierId,
  });

  const { data: plans } = useQuery({
    queryKey: ['site-plans', chantierId],
    queryFn: async () => {
      // Le plus récent d'abord : c'est la version courante.
      const { data } = await supabase.from('site_plans').select('*').eq('chantier_id', chantierId!).order('created_at', { ascending: false });
      return data || [];
    },
    enabled: !!chantierId,
  });

  const { data: tasks } = useQuery({
    queryKey: ['site-tasks', chantierId],
    queryFn: async () => {
      const { data } = await supabase
        .from('site_tasks')
        .select('*, workers(name)')
        .eq('chantier_id', chantierId!)
        .order('position')
        .order('created_at');
      return data || [];
    },
    enabled: !!chantierId,
  });

  const invalidate = (key: string) => queryClient.invalidateQueries({ queryKey: [key, chantierId] });

  const toggleAssignment = useMutation({
    mutationFn: async ({ workerId, assigned }: { workerId: string; assigned: boolean }) => {
      if (assigned) {
        const { error } = await supabase.from('chantier_workers').insert({ chantier_id: chantierId!, worker_id: workerId });
        if (error) throw error;
      } else {
        const { error } = await supabase.from('chantier_workers').delete().eq('chantier_id', chantierId!).eq('worker_id', workerId);
        if (error) throw error;
      }
    },
    onSuccess: () => invalidate('chantier-workers'),
    onError: (e: Error) => toast.error(e.message),
  });

  const addLink = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('site_links').insert({ chantier_id: chantierId!, label: linkLabel.trim(), url: linkUrl.trim() });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('common.save'));
      setLinkLabel(''); setLinkUrl('');
      invalidate('site-links');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteLink = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('site_links').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidate('site-links'),
  });

  const handlePlanUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !chantierId) return;
    const path = `${chantierId}/${Date.now()}-${file.name}`;
    const { error: uploadError } = await supabase.storage.from('site-plans').upload(path, file);
    if (uploadError) { toast.error(uploadError.message); return; }
    const { error } = await supabase.from('site_plans').insert({
      chantier_id: chantierId,
      label: planLabel.trim() || file.name,
      file_path: path,
      mime_type: file.type || null,
    });
    if (error) { toast.error(error.message); return; }
    toast.success(t('docs.planUploaded'));
    setPlanLabel('');
    if (planInputRef.current) planInputRef.current.value = '';
    invalidate('site-plans');
  };

  const openPlan = async (filePath: string) => {
    // Bucket privé : on génère une URL signée à la demande (1 h).
    const { data, error } = await supabase.storage.from('site-plans').createSignedUrl(filePath, 3600);
    if (error || !data?.signedUrl) { toast.error(error?.message || 'Erreur'); return; }
    window.open(data.signedUrl, '_blank');
  };

  const deletePlan = useMutation({
    mutationFn: async (plan: { id: string; file_path: string }) => {
      await supabase.storage.from('site-plans').remove([plan.file_path]);
      const { error } = await supabase.from('site_plans').delete().eq('id', plan.id);
      if (error) throw error;
    },
    onSuccess: () => invalidate('site-plans'),
  });

  const importDevis = useMutation({
    mutationFn: async () => {
      // Une ligne de devis = une tâche ; l'ordre du devis est conservé.
      const lines = devisText.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) return;
      const basePosition = (tasks?.length || 0);
      const { error } = await supabase.from('site_tasks').insert(
        lines.map((description, i) => ({ chantier_id: chantierId!, description, position: basePosition + i }))
      );
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('tasks.imported'));
      setDevisText('');
      invalidate('site-tasks');
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updateTask = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Record<string, unknown> }) => {
      const { error } = await supabase.from('site_tasks').update(patch as never).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidate('site-tasks'),
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteTask = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('site_tasks').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => invalidate('site-tasks'),
  });

  const assignedIds = new Set((assignments || []).map((a: { worker_id: string }) => a.worker_id));

  return (
    <Dialog open={!!chantier} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{chantier?.name}</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="workers">
          <TabsList className="w-full grid grid-cols-3 mb-4">
            <TabsTrigger value="workers" className="flex items-center gap-1.5 text-xs sm:text-sm">
              <Users className="w-4 h-4" />{t('common.workers')}
            </TabsTrigger>
            <TabsTrigger value="docs" className="flex items-center gap-1.5 text-xs sm:text-sm">
              <FileText className="w-4 h-4" />{t('docs.documents')}
            </TabsTrigger>
            <TabsTrigger value="tasks" className="flex items-center gap-1.5 text-xs sm:text-sm">
              <ListChecks className="w-4 h-4" />{t('tasks.tasks')}
            </TabsTrigger>
          </TabsList>

          {/* Affectations */}
          <TabsContent value="workers" className="space-y-2">
            <p className="text-sm text-muted-foreground">{t('admin.assignHint')}</p>
            {(workers || []).map((w: { id: string; name: string }) => (
              <label key={w.id} className="flex items-center gap-3 py-2.5 px-3 rounded-xl bg-muted/50 cursor-pointer">
                <Checkbox
                  checked={assignedIds.has(w.id)}
                  onCheckedChange={(checked) => toggleAssignment.mutate({ workerId: w.id, assigned: checked === true })}
                />
                <span className="font-medium text-sm">{w.name}</span>
              </label>
            ))}
            {(workers || []).length === 0 && (
              <p className="text-muted-foreground text-sm text-center py-4">{t('common.noData')}</p>
            )}
          </TabsContent>

          {/* Documents : liens + plans */}
          <TabsContent value="docs" className="space-y-5">
            <div className="space-y-2">
              <p className="font-semibold text-sm flex items-center gap-2">
                <Link2 className="w-4 h-4 text-primary" />{t('docs.links')}
              </p>
              {(links || []).map((l: { id: string; label: string; url: string }) => (
                <div key={l.id} className="flex items-center justify-between py-2 px-3 rounded-xl bg-muted/50 text-sm gap-2">
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary flex items-center gap-1.5 truncate">
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{l.label}</span>
                  </a>
                  <Button variant="ghost" size="sm" onClick={() => deleteLink.mutate(l.id)}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
              <div className="flex gap-2">
                <Input placeholder={t('docs.linkLabel')} value={linkLabel} onChange={(e) => setLinkLabel(e.target.value)} className="flex-1" />
                <Input placeholder="https://drive.google.com/…" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} className="flex-[1.4]" />
                <Button size="sm" onClick={() => addLink.mutate()} disabled={!linkLabel.trim() || !linkUrl.trim().startsWith('http')}>
                  {t('common.create')}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-sm flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" />{t('docs.plans')}
              </p>
              {(plans || []).map((p: { id: string; label: string; file_path: string; created_at: string }, i: number) => (
                <div key={p.id} className={`flex items-center justify-between py-2 px-3 rounded-xl text-sm gap-2 ${i === 0 ? 'bg-primary/10' : 'bg-muted/50'}`}>
                  <button onClick={() => openPlan(p.file_path)} className="font-medium text-left flex items-center gap-1.5 truncate">
                    <FileDown className="w-3.5 h-3.5 shrink-0 text-primary" />
                    <span className="truncate">{p.label}</span>
                    {i === 0 && <Badge className="rounded-lg text-[10px] bg-primary/15 text-primary border-0 ml-1">{t('docs.latest')}</Badge>}
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs text-muted-foreground">{format(new Date(p.created_at), 'dd/MM/yy HH:mm')}</span>
                    <Button variant="ghost" size="sm" onClick={() => deletePlan.mutate(p)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
              <div className="flex gap-2 items-center">
                <Input placeholder={t('docs.planLabel')} value={planLabel} onChange={(e) => setPlanLabel(e.target.value)} className="flex-1" />
                <Button size="sm" variant="outline" onClick={() => planInputRef.current?.click()}>
                  <Upload className="w-4 h-4 mr-1" />{t('docs.uploadPlan')}
                </Button>
                <input ref={planInputRef} type="file" accept="application/pdf,image/*" className="hidden" onChange={handlePlanUpload} />
              </div>
            </div>
          </TabsContent>

          {/* Tâches (import devis) */}
          <TabsContent value="tasks" className="space-y-4">
            <div className="space-y-2">
              <p className="font-semibold text-sm">{t('tasks.importFromDevis')}</p>
              <Textarea
                placeholder={t('tasks.importPlaceholder')}
                value={devisText}
                onChange={(e) => setDevisText(e.target.value)}
                rows={4}
                className="text-sm"
              />
              <Button size="sm" onClick={() => importDevis.mutate()} disabled={!devisText.trim() || importDevis.isPending}>
                {t('tasks.import')}
              </Button>
            </div>

            <div className="space-y-2">
              {(tasks || []).map((task: { id: string; description: string; status: string; priority: number; assigned_worker_id: string | null; workers?: { name: string } | null }) => (
                <div key={task.id} className="py-2.5 px-3 rounded-xl bg-muted/50 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-sm font-medium ${task.status === 'done' ? 'line-through text-muted-foreground' : ''}`}>
                      {task.description}
                    </p>
                    <Button variant="ghost" size="sm" className="shrink-0" onClick={() => deleteTask.mutate(task.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Select value={task.status} onValueChange={(status) => updateTask.mutate({ id: task.id, patch: { status } })}>
                      <SelectTrigger className="h-8 w-32 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="todo">{t('tasks.todo')}</SelectItem>
                        <SelectItem value="in_progress">{t('tasks.inProgress')}</SelectItem>
                        <SelectItem value="done">{t('tasks.done')}</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select value={String(task.priority)} onValueChange={(p) => updateTask.mutate({ id: task.id, patch: { priority: parseInt(p) } })}>
                      <SelectTrigger className="h-8 w-28 text-xs">
                        <Badge className={`rounded ${PRIORITY_STYLES[task.priority]}`}>{t(`tasks.priority${task.priority}` as never)}</Badge>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">{t('tasks.priority1')}</SelectItem>
                        <SelectItem value="2">{t('tasks.priority2')}</SelectItem>
                        <SelectItem value="3">{t('tasks.priority3')}</SelectItem>
                      </SelectContent>
                    </Select>
                    <Select
                      value={task.assigned_worker_id || 'none'}
                      onValueChange={(v) => updateTask.mutate({ id: task.id, patch: { assigned_worker_id: v === 'none' ? null : v } })}
                    >
                      <SelectTrigger className="h-8 flex-1 min-w-32 text-xs">
                        <SelectValue placeholder={t('tasks.assignTo')} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t('tasks.unassigned')}</SelectItem>
                        {(workers || []).map((w: { id: string; name: string }) => (
                          <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))}
              {(tasks || []).length === 0 && (
                <p className="text-muted-foreground text-sm text-center py-4">{t('common.noData')}</p>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};

export default SiteDetailDialog;
