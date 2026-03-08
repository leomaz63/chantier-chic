import React, { useState } from 'react';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

const AdminWorkers: React.FC = () => {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');

  const { data: workers } = useQuery({
    queryKey: ['workers-all'],
    queryFn: async () => {
      const { data } = await supabase.from('workers').select('*').order('name');
      return data || [];
    },
  });

  const createWorker = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('workers').insert({ name: newName });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('common.save'));
      setNewName('');
      setShowCreate(false);
      queryClient.invalidateQueries({ queryKey: ['workers-all'] });
    },
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from('workers').update({ is_active }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workers-all'] });
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-foreground">{t('admin.manageWorkers')}</h2>
        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="w-4 h-4 mr-1" />
              {t('admin.createWorker')}
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('admin.createWorker')}</DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <Input
                placeholder={t('admin.workerName')}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <Button className="w-full" onClick={() => createWorker.mutate()} disabled={!newName.trim()}>
                {t('common.create')}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-3">
        {workers?.map((w) => (
          <Card key={w.id}>
            <CardContent className="flex items-center justify-between py-4">
              <div className="flex items-center gap-3">
                <Users className="w-5 h-5 text-primary" />
                <p className="font-semibold text-foreground">{w.name}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={w.is_active ? 'default' : 'secondary'}>
                  {w.is_active ? t('common.active') : t('common.archived')}
                </Badge>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => toggleActive.mutate({ id: w.id, is_active: !w.is_active })}
                >
                  {w.is_active ? t('admin.archiveSite') : t('admin.activateSite')}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
        {(!workers || workers.length === 0) && (
          <p className="text-muted-foreground text-center py-8">{t('common.noData')}</p>
        )}
      </div>
    </div>
  );
};

export default AdminWorkers;
