import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { signOut } from "firebase/auth";
import React from "react";
import { Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { COLORS, SPACING } from "../../constants/theme";
import { auth } from "../../services/firebase";

export default function AdminDashboard() {
  const router = useRouter();

  const handleLogout = async () => {
    try {
      await signOut(auth);
      router.replace("/");
    } catch (error) {
      Alert.alert("Error", "No se pudo cerrar sesión");
    }
  };

  const MenuCard = ({ title, icon, onPress, color, subtitle }: any) => (
    <TouchableOpacity
      style={[styles.card, { borderLeftColor: color }]}
      onPress={onPress}
    >
      <MaterialCommunityIcons name={icon} size={40} color={color} />
      <View style={{ flex: 1, marginLeft: SPACING.m }}>
        <Text style={styles.cardTitle}>{title}</Text>
        {subtitle && <Text style={styles.cardSubtitle}>{subtitle}</Text>}
      </View>
      <MaterialCommunityIcons
        name="chevron-right"
        size={24}
        color={COLORS.textSecondary}
      />
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hola, Admin</Text>
          <Text style={styles.subtitle}>Panel de Control</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
          <MaterialCommunityIcons
            name="logout"
            size={24}
            color={COLORS.error}
          />
        </TouchableOpacity>
      </View>

      <View style={styles.grid}>
        {/* 1. IR AL INVENTARIO */}
        <MenuCard
          title="Gestión de Inventario"
          subtitle="Crear y editar licores"
          icon="bottle-wine"
          color={COLORS.primary}
          onPress={() => router.push("/(admin)/inventory" as any)}
        />

        {/* 2. IR A REPORTES (YA CONECTADO) */}
        <MenuCard
          title="Reportes de Ventas"
          subtitle="Historial y PDF Global"
          icon="file-chart"
          color={COLORS.secondary}
          onPress={() => router.push("/(admin)/sales" as any)}
        />

        {/* 3. CAJEROS (Próximamente o podrías usarlo para crear usuarios) */}
        <MenuCard
          title="Gestión de Cajeros"
          subtitle="Control de usuarios"
          icon="account-group"
          color={COLORS.accent}
          onPress={() =>
            Alert.alert(
              "Info",
              "Para crear cajeros, por ahora usa la consola de Firebase o implementa un formulario de registro."
            )
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: SPACING.l,
    paddingTop: 60,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: SPACING.xl,
  },
  greeting: { fontSize: 28, color: COLORS.textPrimary, fontWeight: "bold" },
  subtitle: {
    fontSize: 14,
    color: COLORS.primary,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  logoutButton: {
    padding: SPACING.s,
    backgroundColor: "rgba(255, 82, 82, 0.1)",
    borderRadius: 12,
  },
  grid: { gap: SPACING.m },
  card: {
    backgroundColor: COLORS.surface,
    padding: SPACING.l,
    borderRadius: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderLeftWidth: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 4,
  },
  cardTitle: { fontSize: 18, color: COLORS.textPrimary, fontWeight: "600" },
  cardSubtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 4 },
});
