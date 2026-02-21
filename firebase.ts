import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBz5EJzoxAXoLZ3KOmnL96YxdA9Ytz0EkE",
  authDomain: "metacash-96b0b.firebaseapp.com",
  projectId: "metacash-96b0b",
  storageBucket: "metacash-96b0b.firebasestorage.app",
  messagingSenderId: "77383787558",
  appId: "1:77383787558:web:6844ac9a2abbce4cd232e7",
  measurementId: "G-KZ0E5K61P1"
};

// 🔥 Evita erro de app duplicado
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);
export const db = getFirestore(app);

