import { useRouter } from "expo-router";
import { signInWithEmailAndPassword } from "firebase/auth"; // Importamos Auth
import { doc, getDoc } from "firebase/firestore"; // Importamos Firestore
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { COLORS, SPACING } from "../constants/theme";
import { auth, db } from "../services/firebase"; // Tu archivo de configuración

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (email === "" || password === "") {
      Alert.alert("Error", "Por favor completa todos los campos");
      return;
    }

    setLoading(true);

    try {
      // 1. Intentar iniciar sesión con Authentication
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password
      );
      const user = userCredential.user;

      // 2. Buscar el rol del usuario en Firestore (Base de datos)
      const userDocRef = doc(db, "users", user.uid);
      const userDoc = await getDoc(userDocRef);

      if (userDoc.exists()) {
        const userData = userDoc.data();
        const role = userData.role;

        // 3. Redirigir según el rol
        if (role === "admin") {
          router.replace("/(admin)/dashboard" as any);
        } else if (role === "cashier") {
          router.replace("/(cashier)/pos" as any);
        } else {
          Alert.alert(
            "Acceso Denegado",
            "Tu usuario no tiene un rol asignado."
          );
        }
      } else {
        Alert.alert(
          "Error",
          "No se encontraron datos de usuario en el sistema."
        );
      }
    } catch (error: any) {
      console.error(error);
      let msg = "Ocurrió un error al iniciar sesión";
      if (error.code === "auth/invalid-email") msg = "El correo no es válido.";
      if (error.code === "auth/user-not-found") msg = "Usuario no encontrado.";
      if (error.code === "auth/wrong-password") msg = "Contraseña incorrecta.";
      if (error.code === "auth/invalid-credential")
        msg = "Credenciales inválidas.";
      Alert.alert("Error de Login", msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>LICORERÍA APP</Text>
        <Text style={styles.subtitle}>Sistema de Gestión</Text>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Correo Electrónico</Text>
          <TextInput
            placeholder="ej. admin@licor.com"
            placeholderTextColor={COLORS.textSecondary}
            style={styles.input}
            onChangeText={setEmail}
            value={email}
            autoCapitalize="none"
            keyboardType="email-address"
          />
        </View>

        <View style={styles.inputContainer}>
          <Text style={styles.label}>Contraseña</Text>
          <TextInput
            placeholder="******"
            placeholderTextColor={COLORS.textSecondary}
            secureTextEntry
            style={styles.input}
            onChangeText={setPassword}
            value={password}
          />
        </View>

        <TouchableOpacity
          style={[styles.button, loading && { opacity: 0.7 }]}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#000" />
          ) : (
            <Text style={styles.buttonText}>INGRESAR</Text>
          )}
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: "center",
    padding: SPACING.l,
  },
  card: {
    backgroundColor: COLORS.surface,
    padding: SPACING.xl,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#333",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  title: {
    fontSize: 32,
    color: COLORS.primary,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: SPACING.xs,
    letterSpacing: 1,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginBottom: SPACING.xl,
    textTransform: "uppercase",
    letterSpacing: 2,
  },
  inputContainer: {
    marginBottom: SPACING.m,
  },
  label: {
    color: COLORS.textSecondary,
    marginBottom: SPACING.s,
    fontSize: 12,
    fontWeight: "600",
  },
  input: {
    backgroundColor: "#252525",
    color: COLORS.textPrimary,
    borderRadius: 12,
    padding: SPACING.m,
    borderWidth: 1,
    borderColor: "#333",
    fontSize: 16,
  },
  button: {
    backgroundColor: COLORS.primary,
    padding: SPACING.m,
    borderRadius: 12,
    alignItems: "center",
    marginTop: SPACING.m,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  buttonText: {
    color: "#000",
    fontWeight: "bold",
    fontSize: 16,
    letterSpacing: 1,
  },
});
