import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './store/AppProvider';
import { Shell } from './components/Shell';
import { Home } from './pages/Home';
import { Messages } from './pages/Messages';
import { Canteen } from './pages/Canteen';
import { SelfSelect } from './pages/SelfSelect';
import { StudySeats } from './pages/StudySeats';
import { Transport } from './pages/Transport';
import { CampusMap } from './pages/CampusMap';
import { Timetable } from './pages/Timetable';
import { Grades } from './pages/Grades';
import { Aolan } from './pages/Aolan';
import { Academics } from './pages/Academics';
import { Market } from './pages/Market';
import { RepairProposal } from './pages/RepairProposal';
import { Square } from './pages/Square';
import { Welfare } from './pages/Welfare';
import { Profile } from './pages/Profile';
import { DormLife } from './pages/DormLife';
import { StaffWorkbench } from './pages/StaffWorkbench';
import { ClassGroup } from './pages/ClassGroup';

export default function App() {
  return (
    <HashRouter>
      <AppProvider>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/" element={<Home />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/canteen" element={<Canteen />} />
            <Route path="/canteen/self-select" element={<SelfSelect />} />
            <Route path="/study-seats" element={<StudySeats />} />
            <Route path="/transport" element={<Transport />} />
            <Route path="/campus-map" element={<CampusMap />} />
            <Route path="/timetable" element={<Timetable />} />
            <Route path="/grades" element={<Grades />} />
            <Route path="/aolan" element={<Aolan />} />
            <Route path="/academics" element={<Academics />} />
            <Route path="/market" element={<Market />} />
            <Route path="/repair-proposal" element={<RepairProposal />} />
            <Route path="/square" element={<Square />} />
            <Route path="/welfare" element={<Welfare />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/dorm-life" element={<DormLife />} />
            <Route path="/staff-workbench" element={<StaffWorkbench />} />
            <Route path="/class-group" element={<ClassGroup />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </AppProvider>
    </HashRouter>
  );
}
