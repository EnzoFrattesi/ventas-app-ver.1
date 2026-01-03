import { initializeApp } from 'firebase/app';
// NOTA: Cambiamos getAuth por initializeAuth para React Native
import ReactNativeAsyncStorage from '@react-native-async-storage/async-storage';
import { getReactNativePersistence, initializeAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

// IMPORTANTE: REEMPLAZA ESTE BLOQUE CON EL QUE COPIES DE TU CONSOLA DE FIREBASE
// Asegúrate de que no falte ninguna letra ni símbolo.
const firebaseConfig = {
  apiKey: "AIzaSyC8O_UiTG-d2_CGb5IXLmGCf0fFhtHvH_Q", // <--- CUIDADO AQUÍ
  authDomain: "my-app-ac3bd.firebaseapp.com",
  databaseURL: "https://my-app-ac3bd-default-rtdb.firebaseio.com",
  projectId: "my-app-ac3bd",
  storageBucket: "my-app-ac3bd.firebasestorage.app",
  messagingSenderId: "149811444430",
  appId: "1:149811444430:web:49a2c31f183b3fe564ee9f",
  measurementId: "G-DWW2ZPP2JT"
};

// 1. Inicializar Firebase
const app = initializeApp(firebaseConfig);

// 2. Inicializar Auth con Persistencia (Para que no se cierre la sesión sola)
export const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(ReactNativeAsyncStorage)
});

// 3. Exportar la Base de Datos
export const db = getFirestore(app);