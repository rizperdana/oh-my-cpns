import { BrowserRouter, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { AuthProvider } from "./lib/auth";
import Drill from "./pages/Drill";
import Exam from "./pages/Exam";
import Flow from "./pages/Flow";
import FormationDetail from "./pages/FormationDetail";
import Formations from "./pages/Formations";
import Home from "./pages/Home";
import Leaderboard from "./pages/Leaderboard";
import Login from "./pages/Login";
import Practice from "./pages/Practice";
import Profile from "./pages/Profile";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/formasi" element={<Formations />} />
            <Route path="/formasi/:id" element={<FormationDetail />} />
            <Route path="/alur" element={<Flow />} />
            <Route path="/latihan" element={<Practice />} />
            <Route path="/dril" element={<Drill />} />
            <Route path="/ujian/:id" element={<Exam />} />
            <Route path="/peringkat" element={<Leaderboard />} />
            <Route path="/masuk" element={<Login />} />
            <Route path="/profil" element={<Profile />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </Layout>
      </AuthProvider>
    </BrowserRouter>
  );
}
