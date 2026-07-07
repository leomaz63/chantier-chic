import React, { useState, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/i18n/LanguageContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { HardHat, Clock, Camera, MessageSquare, LogOut, CheckCircle2, CalendarDays, Palmtree, BarChart3 } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import WorkerTasks from '@/components/worker/WorkerTasks';
import WorkerDocuments from '@/components/worker/WorkerDocuments';
import NotificationsBell from '@/components/worker/NotificationsBell';
import { toast } from 'sonner';
import { format, differenceInCalendarDays } from 'date-fns';

function getVacationYearStart(): string {
  const now = new Date();
  const year = now.getMonth() >= 4 ? now.getFullYear() : now.getFullYear() - 1;
  return `${year}-05-01`;
}

const WorkerDashboard: React.FC = () => {
  const { user, logout } = useAuth();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [selectedChantier, setSelectedChantier] = useState('');
  const [message, setMessage] = useState('');
  const [selectedDate, setSelectedDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [dayFraction, setDayFraction] = useState<1 | 0.5>(1);
  const [vacationStart, setVacationStart] = useState('');
  const [vacationEnd, setVacationEnd] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: chantiers } = useQuery({
    queryKey: ['chantiers-active', user?.id],
    queryFn: async () => {
      // Les RLS ne retournent que les chantiers actifs auxquels ce compagnon
      // est affecté (table chantier_workers) : garde-fou contre les erreurs.
      const { data } = await supabase.from('chantiers').select('*').eq('is_active', true).order('name');
      return data || [];
    },
    enabled: !!user?.id,
  });

  const today = format(new Date(), 'yyyy-MM-dd');

  // Check if attendance exists for the selected date
  const { data: selectedDateAttendance } = useQuery({
    queryKey: ['attendance-date', user?.id, selectedDate],
    queryFn: async () => {
      const { data } = await supabase
        .from('attendance')
        .select('*, chantiers(name)')
        .eq('worker_id', user!.id)
        .eq('date', selectedDate)
        .maybeSingle();
      return data;
    },
    enabled: !!user?.id,
  });

  // Full attendance history (no month filter - get all for monthly summary)
  const { data: allAttendance } = useQuery({
    queryKey: ['attendance-all', user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('attendance')
        .select('*, chantiers(name)')
        .eq('worker_id', user!.id)
        .order('date', { ascending: false });
      return data || [];
    },
    enabled: !!user?.id,
  });

  const { data: workerInfo } = useQuery({
    queryKey: ['worker-info', user?.id],
    queryFn: async () => {
      const { data } = await supabase.from('workers').select('*').eq('id', user!.id).single();
      return data;
    },
    enabled: !!user?.id,
  });

  const vacationYearStart = getVacationYearStart();

  const { data: vacations } = useQuery({
    queryKey: ['my-vacations', user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('vacation_requests')
        .select('*')
        .eq('worker_id', user!.id)
        .gte('start_date', vacationYearStart)
        .order('start_date', { ascending: false });
      return data || [];
    },
    enabled: !!user?.id,
  });

  const usedVacationDays = vacations?.filter((v: any) => v.status === 'approved').reduce((s: number, v: any) => s + v.days_count, 0) || 0;
  const allowedDays = (workerInfo as any)?.vacation_days_allowed || 25;
  const remainingDays = allowedDays - usedVacationDays;

  // Monthly summary: group attendance by month
  const monthlySummary = React.useMemo(() => {
    if (!allAttendance) return [];
    const map = new Map<string, number>();
    allAttendance.forEach((entry: any) => {
      const monthKey = format(new Date(entry.date), 'yyyy-MM');
      map.set(monthKey, (map.get(monthKey) || 0) + Number(entry.day_fraction ?? 1));
    });
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, count]) => ({ month, count }));
  }, [allAttendance]);

  const logAttendance = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('attendance').insert({
        worker_id: user!.id,
        chantier_id: selectedChantier,
        date: selectedDate,
        day_fraction: dayFraction,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('worker.arrivalLogged'));
      queryClient.invalidateQueries({ queryKey: ['attendance-date'] });
      queryClient.invalidateQueries({ queryKey: ['attendance-all'] });
    },
    onError: () => {
      toast.error(t('worker.alreadyLogged'));
    },
  });

  const requestVacation = useMutation({
    mutationFn: async () => {
      const days = differenceInCalendarDays(new Date(vacationEnd), new Date(vacationStart)) + 1;
      const { error } = await supabase.from('vacation_requests').insert({
        worker_id: user!.id,
        start_date: vacationStart,
        end_date: vacationEnd,
        days_count: days,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t('worker.vacationRequested'));
      setVacationStart('');
      setVacationEnd('');
      queryClient.invalidateQueries({ queryKey: ['my-vacations'] });
    },
  });

  const sendMessage = useMutation({
    mutationFn: async () => {
      const chantierId = selectedDateAttendance?.chantier_id || selectedChantier;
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
    const chantierId = selectedDateAttendance?.chantier_id || selectedChantier;
    const fileName = `${user!.id}/${today}/${Date.now()}-${file.name}`;
    const { error: uploadError } = await supabase.storage.from('site-photos').upload(fileName, file);
    if (uploadError) { toast.error(uploadError.message); return; }
    const { data: urlData } = supabase.storage.from('site-photos').getPublicUrl(fileName);
    await supabase.from('site_photos').insert({ worker_id: user!.id, chantier_id: chantierId, photo_url: urlData.publicUrl });
    toast.success(t('worker.photoUploaded'));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const activeChantierId = selectedDateAttendance?.chantier_id || selectedChantier;
  const vacationDaysValid = vacationStart && vacationEnd && new Date(vacationEnd) >= new Date(vacationStart);

  // Recent history: last 10 entries
  const recentHistory = allAttendance?.slice(0, 10) || [];

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <div className="gradient-dark text-accent-foreground px-4 py-5 safe-area-top">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center shadow-primary-glow">
              <HardHat className="w-5 h-5 text-primary-foreground" />
            </div>
            <div>
              <p className="font-bold text-lg leading-tight">{user?.name}</p>
              <p className="text-xs text-accent-foreground/60">{t('worker.welcome')}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <NotificationsBell />
            <ThemeToggle />
            <Button variant="ghost" size="icon" onClick={logout} className="text-accent-foreground/70 hover:text-accent-foreground hover:bg-accent-foreground/10 rounded-xl">
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="p-4 space-y-4 max-w-lg mx-auto -mt-2 relative z-10 stagger-children">
        {/* Today's status */}

        {/* Log attendance (with date picker) */}
        <Card className="glass-card border-0 shadow-medium overflow-hidden">
          <div className="h-1 gradient-primary w-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t('worker.selectSite')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">{t('worker.selectDate')}</Label>
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                max={today}
                className="h-12 rounded-xl bg-muted/50 border-border/50"
              />
            </div>
            <Select value={selectedChantier} onValueChange={setSelectedChantier}>
              <SelectTrigger className="h-12 rounded-xl bg-muted/50 border-border/50">
                <SelectValue placeholder={t('worker.selectSite')} />
              </SelectTrigger>
              <SelectContent>
                {chantiers?.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!selectedDateAttendance && (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={dayFraction === 1 ? 'default' : 'outline'}
                  className="rounded-xl h-10"
                  onClick={() => setDayFraction(1)}
                >
                  {t('worker.fullDay')}
                </Button>
                <Button
                  type="button"
                  variant={dayFraction === 0.5 ? 'default' : 'outline'}
                  className="rounded-xl h-10"
                  onClick={() => setDayFraction(0.5)}
                >
                  {t('worker.halfDay')}
                </Button>
              </div>
            )}
            {selectedDateAttendance ? (
              <div className="flex items-center gap-2 text-success py-2">
                <CheckCircle2 className="w-5 h-5" />
                <span className="font-bold text-sm">
                  {t('worker.loggedAt')} {format(new Date(selectedDateAttendance.arrival_time), 'HH:mm')} — {(selectedDateAttendance as any).chantiers?.name}
                  {Number((selectedDateAttendance as any).day_fraction) === 0.5 ? ` (${t('worker.halfDay')})` : ''}
                </span>
              </div>
            ) : (
              <Button
                size="xl"
                className="w-full gradient-primary text-primary-foreground shadow-primary-glow rounded-xl h-14 font-bold text-base transition-all duration-300 hover:-translate-y-0.5"
                onClick={() => logAttendance.mutate()}
                disabled={!selectedChantier || logAttendance.isPending}
              >
                {logAttendance.isPending ? (
                  <div className="animate-spin w-5 h-5 border-2 border-primary-foreground border-t-transparent rounded-full" />
                ) : (
                  <>
                    <Clock className="w-5 h-5 mr-2" />
                    {t('worker.logArrival')}
                  </>
                )}
              </Button>
            )}
          </CardContent>
        </Card>

        {/* Photo & Message */}
        {activeChantierId && (
          <div className="grid grid-cols-2 gap-3">
            <Card className="glass-card border-0 shadow-medium hover-lift cursor-pointer" onClick={() => fileInputRef.current?.click()}>
              <CardContent className="pt-5 pb-5 flex flex-col items-center gap-2">
                <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <Camera className="w-6 h-6 text-primary" />
                </div>
                <span className="text-sm font-semibold text-foreground">{t('worker.addPhoto')}</span>
                <input ref={fileInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={handlePhotoUpload} />
              </CardContent>
            </Card>
            <Card className="glass-card border-0 shadow-medium">
              <CardContent className="pt-4 pb-4 space-y-2">
                <Textarea
                  placeholder={t('worker.messagePlaceholder')}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={2}
                  className="resize-none rounded-xl bg-muted/50 border-border/50 text-sm"
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full rounded-lg"
                  onClick={() => sendMessage.mutate()}
                  disabled={!message.trim() || sendMessage.isPending}
                >
                  <MessageSquare className="w-4 h-4 mr-1" />
                  {t('worker.addMessage')}
                </Button>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Tâches assignées */}
        <WorkerTasks />

        {/* Documents du chantier sélectionné */}
        {activeChantierId && <WorkerDocuments chantierId={activeChantierId} />}

        {/* Monthly Summary */}
        <Card className="glass-card border-0 shadow-medium">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <BarChart3 className="w-4 h-4 text-primary" />
              </div>
              {t('worker.monthlySummary')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {monthlySummary.length > 0 ? (
              <div className="space-y-2">
                {monthlySummary.map(({ month, count }) => (
                  <div key={month} className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-muted/50 text-sm">
                    <span className="font-semibold capitalize">
                      {format(new Date(month + '-01'), 'MMMM yyyy')}
                    </span>
                    <Badge variant="secondary" className="rounded-lg font-mono text-xs">
                      {count} {t('worker.daysWorked')}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm text-center py-4">{t('worker.noHistory')}</p>
            )}
          </CardContent>
        </Card>

        {/* Vacation section */}
        <Card className="glass-card border-0 shadow-medium">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center justify-between">
              <span className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-success/10 flex items-center justify-center">
                  <Palmtree className="w-4 h-4 text-success" />
                </div>
                {t('worker.vacation')}
              </span>
              <Badge className="rounded-lg font-mono text-xs bg-success/10 text-success border-0 px-3 py-1">
                {remainingDays} {t('worker.vacationRemaining')}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">{t('worker.vacationFrom')}</Label>
                <Input type="date" value={vacationStart} onChange={(e) => setVacationStart(e.target.value)} className="rounded-xl bg-muted/50 border-border/50 h-10" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">{t('worker.vacationTo')}</Label>
                <Input type="date" value={vacationEnd} onChange={(e) => setVacationEnd(e.target.value)} className="rounded-xl bg-muted/50 border-border/50 h-10" />
              </div>
            </div>
            <Button
              variant="outline"
              className="w-full rounded-xl border-success/30 text-success hover:bg-success/10"
              onClick={() => requestVacation.mutate()}
              disabled={!vacationDaysValid || requestVacation.isPending}
            >
              <Palmtree className="w-4 h-4 mr-2" />
              {t('worker.requestVacation')}
            </Button>

            {vacations && vacations.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="text-sm font-semibold text-foreground">{t('worker.myVacations')}</p>
                {vacations.map((v: any) => (
                  <div key={v.id} className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-muted/50 text-sm">
                    <span className="font-medium">{format(new Date(v.start_date), 'dd/MM')} → {format(new Date(v.end_date), 'dd/MM/yyyy')}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground font-mono">{v.days_count}j</span>
                      <Badge
                        className={`rounded-lg text-xs ${
                          v.status === 'approved'
                            ? 'bg-success/10 text-success border-0'
                            : v.status === 'rejected'
                            ? 'bg-destructive/10 text-destructive border-0'
                            : 'bg-warning/10 text-warning border-0'
                        }`}
                      >
                        {t(`worker.vacation${v.status.charAt(0).toUpperCase() + v.status.slice(1)}` as any)}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Attendance History */}
        <Card className="glass-card border-0 shadow-medium">
          <CardHeader className="pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <CalendarDays className="w-4 h-4 text-primary" />
              </div>
              {t('worker.history')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentHistory.length > 0 ? (
              <div className="space-y-2">
                {recentHistory.map((entry: any) => (
                  <div key={entry.id} className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-muted/50 text-sm">
                    <span className="font-semibold">
                      {format(new Date(entry.date), 'dd/MM/yyyy')}
                      {Number(entry.day_fraction) === 0.5 ? ' · ½' : ''}
                    </span>
                    <Badge variant="secondary" className="rounded-lg text-xs">{entry.chantiers?.name}</Badge>
                    <span className="text-primary font-mono font-bold">{format(new Date(entry.arrival_time), 'HH:mm')}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm text-center py-4">{t('worker.noHistory')}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default WorkerDashboard;
