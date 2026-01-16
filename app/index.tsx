import { useRouter } from "expo-router";
import { signInWithEmailAndPassword } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { COLORS } from "../constants/theme";
import { auth, db } from "../services/firebase";
import { hp, normalize, wp } from "../utils/responsive"; // Importamos la utilidad

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    // ... (Misma lógica de antes) ...
    // COPIA TU LÓGICA DE LOGIN AQUÍ (handleLogin) TAL CUAL LA TENÍAS
    // Para no alargar el código repetido, solo pongo el renderizado visual
    if (email === "" || password === "") {
      Alert.alert("Error", "Por favor completa todos los campos");
      return;
    }

    setLoading(true);

    try {
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password,
      );
      const user = userCredential.user;
      const userDocRef = doc(db, "users", user.uid);
      const userDoc = await getDoc(userDocRef);

      if (userDoc.exists()) {
        const userData = userDoc.data();
        const role = userData.role;
        if (role === "admin") router.replace("/(admin)/dashboard" as any);
        else if (role === "cashier") router.replace("/(cashier)/pos" as any);
        else Alert.alert("Acceso Denegado", "Sin rol asignado.");
      } else {
        Alert.alert("Error", "Usuario no encontrado en base de datos.");
      }
    } catch (error: any) {
      Alert.alert("Error de Login", error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1 }}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <Text style={styles.title}>LICORERÍA ANTIDOTO</Text>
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
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
    backgroundColor: COLORS.background,
    justifyContent: "center",
    padding: wp(5), // Padding dinámico (5% del ancho)
  },
  card: {
    backgroundColor: COLORS.surface,
    padding: wp(8),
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
    fontSize: normalize(28), // Fuente dinámica
    color: COLORS.primary,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: hp(1),
  },
  subtitle: {
    fontSize: normalize(14),
    color: COLORS.textSecondary,
    textAlign: "center",
    marginBottom: hp(4),
    textTransform: "uppercase",
  },
  inputContainer: { marginBottom: hp(2) },
  label: {
    color: COLORS.textSecondary,
    marginBottom: 8,
    fontSize: normalize(12),
    fontWeight: "600",
  },
  input: {
    backgroundColor: "#252525",
    color: COLORS.textPrimary,
    borderRadius: 12,
    padding: hp(2), // Padding vertical dinámico
    borderWidth: 1,
    borderColor: "#333",
    fontSize: normalize(16),
  },
  button: {
    backgroundColor: COLORS.primary,
    padding: hp(2),
    borderRadius: 12,
    alignItems: "center",
    marginTop: hp(2),
  },
  buttonText: {
    color: "#000000",
    fontWeight: "bold",
    fontSize: normalize(16),
    letterSpacing: 1,
  },
});
