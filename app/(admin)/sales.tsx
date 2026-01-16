import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth"; // <--- IMPORTANTE
import {
  collection,
  doc,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { COLORS, SPACING } from "../../constants/theme";
import { auth, db } from "../../services/firebase";

export default function AdminSalesScreen() {
  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalRevenue, setTotalRevenue] = useState(0);

  // Estados para Seguridad
  const [securityModalVisible, setSecurityModalVisible] = useState(false);
  const [password, setPassword] = useState("");
  const [selectedSale, setSelectedSale] = useState<any>(null);
  const [verifying, setVerifying] = useState(false);

  useEffect(() => {
    const q = query(collection(db, "sales"), orderBy("date", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const salesData = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setSales(salesData);

      const validSales = salesData.filter((s: any) => s.status !== "cancelled");
      const total = validSales.reduce(
        (acc: number, curr: any) => acc + curr.total,
        0,
      );
      setTotalRevenue(total);

      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // 1. PRIMER PASO: Advertencia
  const handleCancelRequest = (sale: any) => {
    Alert.alert(
      "⚠ ALERTA DE SEGURIDAD",
      `Estás a punto de cancelar la Orden #${sale.id.slice(0, 6)}. Esto afectará la caja y el inventario.\n\n¿Deseas proceder a la validación?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Continuar",
          onPress: () => {
            setSelectedSale(sale);
            setPassword("");
            setSecurityModalVisible(true); // Abrimos el modal de contraseña
          },
        },
      ],
    );
  };

  // 2. SEGUNDO PASO: Verificación de Identidad y Cancelación
  const verifyAndCancel = async () => {
    if (!password) {
      Alert.alert("Error", "Debes ingresar tu contraseña para confirmar.");
      return;
    }

    setVerifying(true);
    try {
      const user = auth.currentUser;
      if (!user || !user.email) return;

      // A. Re-autenticar con Firebase para asegurar que es el Admin
      const credential = EmailAuthProvider.credential(user.email, password);
      await reauthenticateWithCredential(user, credential);

      // B. Si la contraseña es correcta, ejecutamos la cancelación
      await performCancellation(selectedSale);

      // C. Cerrar modal
      setSecurityModalVisible(false);
      setPassword("");
      setSelectedSale(null);
    } catch (error: any) {
      console.error(error);
      Alert.alert(
        "Acceso Denegado",
        "La contraseña es incorrecta. No se puede cancelar la orden.",
      );
    } finally {
      setVerifying(false);
    }
  };

  const performCancellation = async (sale: any) => {
    try {
      const batch = writeBatch(db);

      const saleRef = doc(db, "sales", sale.id);
      batch.update(saleRef, {
        status: "cancelled",
        cancelledAt: serverTimestamp(),
        cancelledBy: auth.currentUser?.email,
      });

      sale.items.forEach((item: any) => {
        const productRef = doc(db, "products", item.id);
        batch.update(productRef, { stock: increment(item.quantity) });
      });

      await batch.commit();
      Alert.alert(
        "Operación Exitosa",
        "Identidad confirmada. Orden cancelada correctamente.",
      );
    } catch (error) {
      Alert.alert("Error", "Fallo en la base de datos.");
    }
  };

  const generateGlobalReport = async () => {
    const validSales = sales.filter((s) => s.status !== "cancelled");
    if (validSales.length === 0) {
      Alert.alert("Aviso", "No hay ventas válidas.");
      return;
    }

    const html = `
      <html>
        <body style="font-family: Helvetica; padding: 30px;">
          <h1 style="text-align: center;">REPORTE DE VENTAS</h1>
          <h2 style="text-align: center;">INGRESOS NETOS: $${totalRevenue.toFixed(2)}</h2>
          <table style="width: 100%; border-collapse: collapse; margin-top:20px;">
            <tr style="background-color: #333; color: #fff;">
              <th style="padding: 8px;">Estado</th>
              <th style="padding: 8px;">Total</th>
            </tr>
            ${sales
              .map(
                (item: any) => `
              <tr style="${item.status === "cancelled" ? "color: #aaa; text-decoration: line-through;" : ""}">
                <td style="padding: 8px; border-bottom: 1px solid #ddd;">${item.status === "cancelled" ? "CANCELADO" : "OK"}</td>
                <td style="padding: 8px; border-bottom: 1px solid #ddd;">$${item.total.toFixed(2)}</td>
              </tr>
            `,
              )
              .join("")}
          </table>
        </body>
      </html>
    `;

    try {
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri);
    } catch (error) {
      Alert.alert("Error", "Fallo al crear PDF");
    }
  };

  const renderSaleItem = ({ item }: { item: any }) => {
    const isCancelled = item.status === "cancelled";

    return (
      <View style={[styles.card, isCancelled && styles.cancelledCard]}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={[styles.dateText, isCancelled && { color: "#aaa" }]}>
              {item.date
                ? new Date(item.date.seconds * 1000).toLocaleString()
                : ""}
            </Text>
            {isCancelled && (
              <Text style={styles.cancelledText}>🚫 CANCELADO</Text>
            )}
          </View>
          <Text
            style={[
              styles.amount,
              isCancelled && {
                color: "#aaa",
                textDecorationLine: "line-through",
              },
            ]}
          >
            ${item.total.toFixed(2)}
          </Text>
        </View>

        <View style={styles.itemsContainer}>
          {item.items?.map((prod: any, index: number) => (
            <Text
              key={index}
              style={[styles.itemText, isCancelled && { color: "#666" }]}
            >
              • {prod.quantity}x {prod.name}
            </Text>
          ))}
        </View>

        <View style={styles.footer}>
          <Text style={styles.cashierText}>
            Cajero: {item.cashierId?.slice(0, 5)}...
          </Text>

          {!isCancelled && (
            <TouchableOpacity
              style={styles.cancelButton}
              onPress={() => handleCancelRequest(item)}
            >
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <MaterialCommunityIcons
                  name="shield-lock"
                  size={16}
                  color="#fff"
                  style={{ marginRight: 4 }}
                />
                <Text style={styles.cancelButtonText}>CANCELAR</Text>
              </View>
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>HISTORIAL DE VENTAS</Text>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Ingresos Netos (Activos)</Text>
        <Text style={styles.summaryValue}>${totalRevenue.toFixed(2)}</Text>
      </View>

      {loading ? (
        <ActivityIndicator color={COLORS.primary} size="large" />
      ) : (
        <FlatList
          data={sales}
          keyExtractor={(item) => item.id}
          renderItem={renderSaleItem}
          contentContainerStyle={{ paddingBottom: 100 }}
        />
      )}

      <TouchableOpacity style={styles.fab} onPress={generateGlobalReport}>
        <MaterialCommunityIcons name="printer" size={30} color="#000" />
      </TouchableOpacity>

      {/* --- MODAL DE SEGURIDAD --- */}
      <Modal visible={securityModalVisible} transparent animationType="fade">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <View style={styles.modalContent}>
            <View style={styles.iconCircle}>
              <MaterialCommunityIcons
                name="lock"
                size={40}
                color={COLORS.primary}
              />
            </View>

            <Text style={styles.modalTitle}>Confirmación de Seguridad</Text>
            <Text style={styles.modalText}>
              Para cancelar esta orden, por favor confirma tu contraseña de
              Administrador.
            </Text>

            <TextInput
              style={styles.passwordInput}
              placeholder="Contraseña"
              placeholderTextColor="#666"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              autoFocus
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalBtnCancel}
                onPress={() => {
                  setSecurityModalVisible(false);
                  setPassword("");
                }}
              >
                <Text style={styles.btnTextCancel}>Cancelar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.modalBtnConfirm}
                onPress={verifyAndCancel}
                disabled={verifying}
              >
                {verifying ? (
                  <ActivityIndicator color="#000" />
                ) : (
                  <Text style={styles.btnTextConfirm}>CONFIRMAR</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: SPACING.m,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: COLORS.textPrimary,
    marginBottom: SPACING.m,
    textAlign: "center",
  },

  summaryCard: {
    backgroundColor: COLORS.surface,
    padding: SPACING.l,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: SPACING.l,
    borderBottomWidth: 4,
    borderBottomColor: COLORS.success,
  },
  summaryLabel: {
    color: COLORS.textSecondary,
    textTransform: "uppercase",
    fontSize: 12,
  },
  summaryValue: { color: COLORS.success, fontSize: 32, fontWeight: "bold" },

  card: {
    backgroundColor: "#1E1E1E",
    borderRadius: 12,
    padding: SPACING.m,
    marginBottom: SPACING.m,
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
  },
  cancelledCard: { borderLeftColor: COLORS.error, opacity: 0.6 },

  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  dateText: { color: COLORS.textPrimary, fontWeight: "bold", fontSize: 14 },
  cancelledText: {
    color: COLORS.error,
    fontWeight: "bold",
    fontSize: 12,
    marginTop: 4,
  },
  amount: { color: COLORS.success, fontSize: 18, fontWeight: "bold" },

  itemsContainer: {
    marginVertical: 8,
    paddingLeft: 8,
    borderLeftWidth: 1,
    borderLeftColor: "#333",
  },
  itemText: { color: COLORS.textSecondary, fontSize: 14, marginBottom: 2 },

  footer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    justifyContent: "space-between",
  },
  cashierText: { color: "#666", fontSize: 12 },
  fab: {
    position: "absolute",
    bottom: 30,
    right: 30,
    backgroundColor: COLORS.primary,
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
  },

  cancelButton: {
    backgroundColor: COLORS.error,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    elevation: 3,
  },
  cancelButtonText: { color: "#fff", fontSize: 12, fontWeight: "bold" },

  // ESTILOS DEL MODAL DE SEGURIDAD
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    justifyContent: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: "#222",
    borderRadius: 20,
    padding: 25,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#444",
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "rgba(255, 215, 0, 0.1)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  modalTitle: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 10,
  },
  modalText: { color: "#aaa", textAlign: "center", marginBottom: 20 },
  passwordInput: {
    width: "100%",
    backgroundColor: "#111",
    color: "#fff",
    padding: 15,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#333",
    fontSize: 16,
    marginBottom: 25,
    textAlign: "center",
  },
  modalActions: { flexDirection: "row", width: "100%", gap: 10 },
  modalBtnCancel: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    backgroundColor: "#333",
    alignItems: "center",
  },
  modalBtnConfirm: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: "center",
  },
  btnTextCancel: { color: "#fff", fontWeight: "bold" },
  btnTextConfirm: { color: "#000", fontWeight: "bold" },
});
