// src/firebase.js
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBrCeA_bf0ywx7dJqF6lVyYaWl0mY0MiTI",
  authDomain: "cobertura-financeira.firebaseapp.com",
  projectId: "cobertura-financeira",
  storageBucket: "cobertura-financeira.firebasestorage.app",
  messagingSenderId: "467146090387",
  appId: "1:467146090387:web:81aefb29a98ff7fcdaea66"
};

// Inicializa o Firebase
const app = initializeApp(firebaseConfig);

// Inicializa e exporta o banco de dados (Firestore)
export const db = getFirestore(app);