import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AboutPage } from './pages/AboutPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { ReportIncidentPage } from './pages/ReportIncidentPage';
import { RoutePlannerPage } from './pages/RoutePlannerPage';
import { SemanticSearchPage } from './pages/SemanticSearchPage';
import { TrafficMap3DPage } from './pages/TrafficMap3DPage';
import { api } from './services/api';
import type { Param2Status } from './types';

export default function App() {
  const [param2Status, setParam2Status] = useState<Param2Status | null>(null);

  const refreshStatus = useCallback(() => {
    api
      .getParam2Status()
      .then(setParam2Status)
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout param2Status={param2Status} />}>
          <Route path="/" element={<LandingPage param2Status={param2Status} />} />
          <Route path="/route-planner" element={<RoutePlannerPage />} />
          <Route
            path="/traffic-updates"
            element={
              <SemanticSearchPage
                param2Status={param2Status}
                onRefreshStatus={refreshStatus}
              />
            }
          />
          <Route
            path="/semantic-search"
            element={
              <SemanticSearchPage
                param2Status={param2Status}
                onRefreshStatus={refreshStatus}
              />
            }
          />
          <Route path="/dashboard" element={<DashboardPage param2Status={param2Status} />} />
          <Route path="/map-3d" element={<TrafficMap3DPage />} />
          <Route
            path="/report"
            element={
              <ReportIncidentPage
                param2Status={param2Status}
                onIncidentCreated={refreshStatus}
              />
            }
          />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/about" element={<AboutPage param2Status={param2Status} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
