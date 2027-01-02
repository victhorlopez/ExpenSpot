// What FitSpot adds to MyAppSpot: its menu and its pages.
import { NavItem } from '@kit';
import { Navigate, NavLink, Route } from 'react-router';
import { DietPage } from './DietPage';
import { HealthPage } from './HealthPage';
import { useI18n } from './i18n/useI18n';
import { RoutinePage } from './RoutinePage';
import { useServices } from './ServicesContext';
import { TrainingPage } from './TrainingPage';
import { WorkoutPage } from './WorkoutPage';

export const FitNav = () => {
  const { t } = useI18n();
  return (
    <>
      <NavItem icon="calendar"><NavLink to="/fit/training">{t.fit.training}</NavLink></NavItem>
      <NavItem icon="dumbbell"><NavLink to="/fit/routine">{t.fit.routine}</NavLink></NavItem>
      <NavItem icon="heart"><NavLink to="/fit/health">{t.health.title}</NavLink></NavItem>
      <NavItem icon="utensils"><NavLink to="/fit/diet">{t.diet.title}</NavLink></NavItem>
    </>
  );
};

/** Says that FitSpot works from this device's copy, when it does. */
export const useFitOfflineText = (): string | undefined => {
  const { fitOffline } = useServices();
  const { t } = useI18n();
  return fitOffline ? t.fit.offline : undefined;
};

/** Goes inside the router's <Routes>. */
export const fitRoutes = (
  <>
    <Route path="/fit/training" element={<TrainingPage />} />
    <Route path="/fit/routine" element={<RoutinePage />} />
    <Route path="/fit/health" element={<HealthPage />} />
    <Route path="/fit/diet" element={<DietPage />} />
    <Route path="/fit/workout" element={<WorkoutPage />} />
    <Route path="/fit/*" element={<Navigate to="/fit/training" replace />} />
  </>
);
