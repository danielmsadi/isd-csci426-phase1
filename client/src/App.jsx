import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import PortalLayout from "./components/PortalLayout";
import PublicLayout from "./components/PublicLayout";
import { Spinner } from "./components/ui";
import Home from "./pages/public/Home";
import Login from "./pages/public/Login";
import NotFound from "./pages/public/NotFound";

// Public pages
const Programs = lazy(() => import("./pages/public/Programs"));
const ProgramDetail = lazy(() => import("./pages/public/ProgramDetail"));
const Courses = lazy(() => import("./pages/public/Courses"));
const Admissions = lazy(() => import("./pages/public/Admissions"));
const Tuition = lazy(() => import("./pages/public/Tuition"));
const About = lazy(() => import("./pages/public/About"));
const Setup = lazy(() => import("./pages/public/Setup"));
const Apply = lazy(() => import("./pages/public/Apply"));
const Application = lazy(() => import("./pages/applicant/Application"));
const ChangePassword = lazy(() => import("./pages/public/ChangePassword"));

// Student portal
const StudentDashboard = lazy(() => import("./pages/student/Dashboard"));
const Advisor = lazy(() => import("./pages/student/Advisor"));
const Registration = lazy(() => import("./pages/student/Registration"));
const Schedule = lazy(() => import("./pages/student/Schedule"));
const Grades = lazy(() => import("./pages/student/Grades"));
const Degree = lazy(() => import("./pages/student/Degree"));
const StudentFinance = lazy(() => import("./pages/student/Finance"));
const StudentRequests = lazy(() => import("./pages/student/Requests"));
const Profile = lazy(() => import("./pages/student/Profile"));

// Admin portal
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const Students = lazy(() => import("./pages/admin/Students"));
const StudentDetail = lazy(() => import("./pages/admin/StudentDetail"));
const AdminCourses = lazy(() => import("./pages/admin/Courses"));
const Sections = lazy(() => import("./pages/admin/Sections"));
const Gradebook = lazy(() => import("./pages/admin/Gradebook"));
const AdminRequests = lazy(() => import("./pages/admin/Requests"));
const Applications = lazy(() => import("./pages/admin/Applications"));
const AdminFinance = lazy(() => import("./pages/admin/Finance"));
const Announcements = lazy(() => import("./pages/admin/Announcements"));
const Settings = lazy(() => import("./pages/admin/Settings"));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route element={<PublicLayout />}>
            <Route index element={<Home />} />
            <Route path="programs" element={<Programs />} />
            <Route path="programs/:id" element={<ProgramDetail />} />
            <Route path="courses" element={<Courses />} />
            <Route path="admissions" element={<Admissions />} />
            <Route path="tuition" element={<Tuition />} />
            <Route path="about" element={<About />} />
          </Route>
          <Route path="login" element={<Login />} />
          <Route path="setup" element={<Setup />} />
          <Route path="apply" element={<Apply />} />
          <Route path="applicant" element={<Application />} />
          <Route path="change-password" element={<ChangePassword />} />

          <Route path="student" element={<PortalLayout role="student" />}>
            <Route index element={<StudentDashboard />} />
            <Route path="advisor" element={<Advisor />} />
            <Route path="registration" element={<Registration />} />
            <Route path="schedule" element={<Schedule />} />
            <Route path="grades" element={<Grades />} />
            <Route path="degree" element={<Degree />} />
            <Route path="finance" element={<StudentFinance />} />
            <Route path="requests" element={<StudentRequests />} />
            <Route path="profile" element={<Profile />} />
          </Route>

          <Route path="admin" element={<PortalLayout role="admin" />}>
            <Route index element={<AdminDashboard />} />
            <Route path="students" element={<Students />} />
            <Route path="students/:id" element={<StudentDetail />} />
            <Route path="courses" element={<AdminCourses />} />
            <Route path="sections" element={<Sections />} />
            <Route path="gradebook" element={<Gradebook />} />
            <Route path="applications" element={<Applications />} />
            <Route path="requests" element={<AdminRequests />} />
            <Route path="finance" element={<AdminFinance />} />
            <Route path="announcements" element={<Announcements />} />
            <Route path="settings" element={<Settings />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
}
