import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { collection, getDocs, orderBy, query, where } from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { COLORS, SPACING } from "../../constants/theme";
import { auth, db } from "../../services/firebase"; // Asegúrate que la ruta sea correcta

export default function DailyClosingScreen() {
  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalDay, setTotalDay] = useState(0);

  // 1. CARGAR VENTAS DE HOY
  useEffect(() => {
    loadDailySales();
  }, []);

  const loadDailySales = async () => {
    setLoading(true);
    try {
      // Calcular inicio del día (00:00:00)
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const salesRef = collection(db, "sales");
      // Filtramos por fecha >= hoy Y por el cajero actual
      const q = query(
        salesRef,
        where("date", ">=", startOfDay),
        where("cashierId", "==", auth.currentUser?.uid),
        orderBy("date", "desc")
      );

      const querySnapshot = await getDocs(q);
      const salesData = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));

      setSales(salesData);

      // Calcular Total
      const total = salesData.reduce(
        (acc: number, curr: any) => acc + curr.total,
        0
      );
      setTotalDay(total);
    } catch (error) {
      console.error("Error cargando ventas:", error);
      Alert.alert("Error", "No se pudieron cargar las ventas del día");
    } finally {
      setLoading(false);
    }
  };

  // 2. GENERAR REPORTE PDF
  const generateClosingReport = async () => {
    if (sales.length === 0) {
      Alert.alert("Vacío", "No hay ventas para reportar hoy.");
      return;
    }

    const dateStr = new Date().toLocaleDateString();

    const html = `
      <html>
        <body style="font-family: Helvetica; padding: 30px;">
          <h1 style="text-align: center; color: #333;">REPORTE DE CIERRE DE CAJA</h1>
          <p><strong>Fecha:</strong> ${dateStr}</p>
          <p><strong>Cajero ID:</strong> ${auth.currentUser?.uid?.slice(
            0,
            6
          )}...</p>
          <hr />
          <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
            <tr style="background-color: #f2f2f2;">
              <th style="padding: 10px; text-align: left;">Hora</th>
              <th style="padding: 10px; text-align: left;">ID Venta</th>
              <th style="padding: 10px; text-align: right;">Monto</th>
            </tr>
            ${sales
              .map(
                (sale: any) => `
              <tr>
                <td style="padding: 8px; border-bottom: 1px solid #ddd;">
                  ${
                    sale.date
                      ? new Date(sale.date.seconds * 1000).toLocaleTimeString()
                      : "-"
                  }
                </td>
                <td style="padding: 8px; border-bottom: 1px solid #ddd;">
                  #${sale.id.slice(0, 6)}
                </td>
                <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right;">
                  $${sale.total.toFixed(2)}
                </td>
              </tr>
            `
              )
              .join("")}
          </table>
          <br />
          <h2 style="text-align: right;">TOTAL RECAUDADO: $${totalDay.toFixed(
            2
          )}</h2>
          <hr />
          <p style="text-align: center; color: #777; font-size: 12px;">Generado automáticamente por Licorería App</p>
        </body>
      </html>
    `;

    try {
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri);
    } catch (error) {
      Alert.alert("Error", "No se pudo generar el PDF");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Cierre de Caja</Text>
      <Text style={styles.date}>{new Date().toLocaleDateString()}</Text>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Ventas Totales Hoy</Text>
        <Text style={styles.summaryValue}>${totalDay.toFixed(2)}</Text>
      </View>

      <Text style={styles.subtitle}>Historial del día</Text>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} />
      ) : (
        <FlatList
          data={sales}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: 100 }}
          renderItem={({ item }) => (
            <View style={styles.row}>
              <View>
                <Text style={styles.rowTime}>
                  {item.date
                    ? new Date(item.date.seconds * 1000).toLocaleTimeString(
                        [],
                        { hour: "2-digit", minute: "2-digit" }
                      )
                    : "--:--"}
                </Text>
                <Text style={styles.rowId}>ID: {item.id.slice(0, 8)}</Text>
              </View>
              <Text style={styles.rowAmount}>+ ${item.total.toFixed(2)}</Text>
            </View>
          )}
          ListEmptyComponent={
            <Text style={styles.empty}>No se han registrado ventas hoy.</Text>
          }
        />
      )}

      <TouchableOpacity style={styles.printBtn} onPress={generateClosingReport}>
        <MaterialCommunityIcons
          name="file-pdf-box"
          size={24}
          color="#000"
          style={{ marginRight: 10 }}
        />
        <Text style={styles.btnText}>GENERAR REPORTE PDF</Text>
      </TouchableOpacity>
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
    fontSize: 28,
    color: COLORS.primary,
    fontWeight: "bold",
    textAlign: "center",
    marginTop: SPACING.m,
  },
  date: {
    fontSize: 16,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginBottom: SPACING.l,
  },

  summaryCard: {
    backgroundColor: COLORS.surface,
    padding: SPACING.l,
    borderRadius: 16,
    alignItems: "center",
    marginBottom: SPACING.l,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  summaryLabel: {
    color: COLORS.textSecondary,
    fontSize: 14,
    textTransform: "uppercase",
  },
  summaryValue: {
    color: COLORS.textPrimary,
    fontSize: 36,
    fontWeight: "bold",
    marginTop: SPACING.s,
  },

  subtitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: SPACING.m,
  },

  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#1E1E1E",
    padding: SPACING.m,
    borderRadius: 8,
    marginBottom: SPACING.s,
  },
  rowTime: { color: COLORS.textPrimary, fontWeight: "bold" },
  rowId: { color: COLORS.textSecondary, fontSize: 12 },
  rowAmount: { color: COLORS.success, fontWeight: "bold", fontSize: 16 },

  empty: { color: COLORS.textSecondary, textAlign: "center", marginTop: 20 },

  printBtn: {
    position: "absolute",
    bottom: 30,
    left: 20,
    right: 20,
    backgroundColor: COLORS.primary,
    height: 55,
    borderRadius: 12,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
  },
  btnText: { color: "#000", fontWeight: "bold", fontSize: 16 },
});
