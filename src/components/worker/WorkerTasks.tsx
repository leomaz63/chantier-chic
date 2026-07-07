import React from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/i18n/LanguageContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ListChecks, Circle, CircleDot, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';

const STATUS_ORDER = ['todo', 'in_progress', 'done'] as const;

const WorkerTasks: React.FC = () => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();

  const { data: tasks } = useQuery({
    queryKey: ['my-tasks', user?.id],
    queryFn: async () => {
      // RLS : seules les tâches assignées à ce compagnon sont retournées.
      const { data } = await supabase
        .from('site_tasks')
        .select('*, chantiers(name)')
        .order('status')
        .order('priority')
        .order('position');
      return data || [];
    },
    enabled: !!user?.id,
  });

  const cycleStatus = useMutation({
    mutationFn: async (task: { id: string; status: string }) => {
      const next = STATUS_ORDER[(STATUS_ORDER.indexOf(task.status as typeof STATUS_ORDER[number]) + 1) % 3];
      const { error } = await supabase.from('site_tasks').update({ status: next }).eq('id', task.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-tasks'] }),
    onError: (e: Error) => toast.error(e.message),
  });

  if (!tasks || tasks.length === 0) return null;

  const statusIcon = (status: string) => {
    if (status === 'done') return <CheckCircle2 className="w-5 h-5 text-success" />;
    if (status === 'in_progress') return <CircleDot className="w-5 h-5 text-warning" />;
    return <Circle className="w-5 h-5 text-muted-foreground" />;
  };

  return (
    <Card className="glass-card border-0 shadow-medium">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
            <ListChecks className="w-4 h-4 text-primary" />
          </div>
          {t('tasks.myTasks')}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {tasks.map((task: { id: string; description: string; status: string; priority: number; chantiers?: { name: string } | null }) => (
          <div key={task.id} className="flex items-center gap-3 py-2.5 px-3 rounded-xl bg-muted/50">
            <Button
              variant="ghost"
              size="icon"
              className="shrink-0 h-9 w-9"
              onClick={() => cycleStatus.mutate(task)}
              disabled={cycleStatus.isPending}
              aria-label={t('tasks.changeStatus')}
            >
              {statusIcon(task.status)}
            </Button>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-medium ${task.status === 'done' ? 'line-through text-muted-foreground' : ''}`}>
                {task.description}
              </p>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xs text-muted-foreground">{task.chantiers?.name}</span>
                {task.priority === 1 && (
                  <Badge className="rounded text-[10px] bg-destructive/10 text-destructive border-0">{t('tasks.priority1')}</Badge>
                )}
              </div>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
};

export default WorkerTasks;
