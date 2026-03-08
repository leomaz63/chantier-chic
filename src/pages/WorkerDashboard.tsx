import React, { useState, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { HardHat, Clock, Camera, MessageSquare, LogOut, CheckCircle2, CalendarDays } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';

const WorkerDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [selectedChantier, setSelectedChantier] = useState('');
  const [message, setMessage] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: chantiers } = useQuery({
    queryKey: ['chantiers-active'],
    queryFn: async () => {
      const { data } = await supabase
        .from('chantiers')
        .select('*')
        .eq('is_active', true)
        .order('name');
      return data || [];
    },
  });

  const today = format(new Date(), 'yyyy-MM-dd');
  const monthStart = format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd');

  const { data: todayAttendance } = useQuery({
    queryKey: ['attendance-today', user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('attendance')
        .select('*, chantiers(name)')
        .eq('worker_id', user!.id)
        .eq('date', today)
        .maybeSingle();
      return data;
    },
    enabled: !!user?.id,
  });

  const { data: attendanceHistory } = useQuery({
    queryKey: ['attendance-history', user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('attendance')
        .select('*, chantiers(name)')
        .eq('worker_id', user!.id)
        .gte('date', monthStart)
        .order('date', { ascending: false });
      return data || [];
    },
    enabled: !!user?.id,
  });

  const logArrival = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('attendance').insert({
        worker_id: user!.id,
        chantier_id: selectedChantier,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('worker.arrivalLogged'));
      queryClient.invalidateQueries({ queryKey: ['attendance-today'] });
    },
    onError: () => {
      toast.error(t('worker.alreadyLogged'));
    },
  });

  const sendMessage = useMutation({
    mutationFn: async () => {
      const chantierId = todayAttendance?.chantier_id || selectedChantier;
      const { error } = await supabase.from('site_messages').insert({
        worker_id: user!.id,
        chantier_id: chantierId,
        message,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('worker.messageSent'));
      setMessage('');
    },
  });

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const chantierId = todayAttendance?.chantier_id || selectedChantier;
    const fileName = `${user!.id}/${today}/${Date.now()}-${file.name}`;

    const { error: uploadError } = await supabase.storage
      .from('site-photos')
      .upload(fileName, file);

    if (uploadError) {
      toast.error(uploadError.message);
      return;
    }

    const { data: urlData } = supabase.storage.from('site-photos').getPublicUrl(fileName);

    await supabase.from('site_photos').insert({
      worker_id: user!.id,
      chantier_id: chantierId,
      photo_url: urlData.publicUrl,
    });

    toast.success(t('worker.photoUploaded'));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const activeChantierId = todayAttendance?.chantier_id || selectedChantier;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="bg-accent text-accent-foreground p-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <HardHat className="w-6 h-6 text-primary" />
          <span className="font-bold text-lg">{t('worker.welcome')}, {user?.name}</span>
        </div>
        <Button variant="ghost" size="icon" onClick={logout} className="text-accent-foreground hover:text-primary">
          <LogOut className="w-5 h-5" />
        </Button>
      </div>

      <div className="p-4 space-y-4 max-w-lg mx-auto">
        {/* Today's status */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Clock className="w-4 h-4 text-primary" />
              {t('worker.todayStatus')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {todayAttendance ? (
              <div className="flex items-center gap-2 text-success">
                <CheckCircle2 className="w-5 h-5" />
                <span className="font-semibold">
                  {t('worker.loggedAt')} {format(new Date(todayAttendance.arrival_time), 'HH:mm')}
                </span>
                <span className="text-muted-foreground ml-1">
                  — {(todayAttendance as any).chantiers?.name}
                </span>
              </div>
            ) : (
              <p className="text-muted-foreground">{t('worker.notLoggedYet')}</p>
            )}
          </CardContent>
        </Card>

        {/* Log arrival */}
        {!todayAttendance && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{t('worker.selectSite')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Select value={selectedChantier} onValueChange={setSelectedChantier}>
                <SelectTrigger>
                  <SelectValue placeholder={t('worker.selectSite')} />
                </SelectTrigger>
                <SelectContent>
                  {chantiers?.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="xl"
                className="w-full"
                onClick={() => logArrival.mutate()}
                disabled={!selectedChantier || logArrival.isPending}
              >
                <Clock className="w-5 h-5 mr-2" />
                {t('worker.logArrival')}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Photo & Message */}
        {activeChantierId && (
          <>
            <Card>
              <CardContent className="pt-4 space-y-3">
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera className="w-5 h-5 mr-2" />
                  {t('worker.addPhoto')}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handlePhotoUpload}
                />
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-4 space-y-3">
                <Textarea
                  placeholder={t('worker.messagePlaceholder')}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={3}
                />
                <Button
                  variant="outline"
                  size="lg"
                  className="w-full"
                  onClick={() => sendMessage.mutate()}
                  disabled={!message.trim() || sendMessage.isPending}
                >
                  <MessageSquare className="w-5 h-5 mr-2" />
                  {t('worker.addMessage')}
                </Button>
              </CardContent>
            </Card>
          </>
        )}

        {/* Attendance History */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center justify-between">
              <span className="flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-primary" />
                {t('worker.history')}
              </span>
              <span className="text-sm font-normal text-muted-foreground">
                {attendanceHistory?.length || 0} {t('worker.daysWorked')}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {attendanceHistory && attendanceHistory.length > 0 ? (
              <div className="space-y-2">
                {attendanceHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between py-2 px-3 rounded-md bg-muted/50 text-sm"
                  >
                    <span className="font-medium">
                      {format(new Date(entry.date), 'dd/MM/yyyy')}
                    </span>
                    <span className="text-muted-foreground">
                      {(entry as any).chantiers?.name}
                    </span>
                    <span className="text-primary font-mono">
                      {format(new Date(entry.arrival_time), 'HH:mm')}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">{t('worker.noHistory')}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default WorkerDashboard;
