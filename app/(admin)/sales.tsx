import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Print from "expo-print"; // Librería para PDF
import * as Sharing from "expo-sharing"; // Librería para compartir
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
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
import { db } from "../../services/firebase";

export default function AdminSalesScreen() {
  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalRevenue, setTotalRevenue] = useState(0);

  useEffect(() => {
    const q = query(collection(db, "sales"), orderBy("date", "desc"));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const salesData = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setSales(salesData);

      const total = salesData.reduce(
        (acc: number, curr: any) => acc + curr.total,
        0
      );
      setTotalRevenue(total);

      setLoading(false);
    });

    return unsubscribe;
  }, []);

  // --- FUNCIÓN PARA GENERAR PDF GLOBAL ---
  const generateGlobalReport = async () => {
    if (sales.length === 0) {
      Alert.alert("Aviso", "No hay ventas para generar un reporte.");
      return;
    }

    const html = `
      <html>
        <body style="font-family: Helvetica; padding: 30px;">
          <h1 style="text-align: center; color: #333;">REPORTE GENERAL DE VENTAS</h1>
          <p><strong>Generado el:</strong> ${new Date().toLocaleString()}</p>
          <hr />
          <table style="width: 100%; border-collapse: collapse; margin-top: 20px;">
            <tr style="background-color: #f2f2f2;">
              <th style="padding: 10px; text-align: left;">Fecha</th>
              <th style="padding: 10px; text-align: left;">Cajero ID</th>
              <th style="padding: 10px; text-align: right;">Total</th>
            </tr>
            ${sales
              .map(
                (item: any) => `
              <tr>
                <td style="padding: 8px; border-bottom: 1px solid #ddd;">
                  ${
                    item.date
                      ? new Date(item.date.seconds * 1000).toLocaleDateString()
                      : "-"
                  }
                </td>
                <td style="padding: 8px; border-bottom: 1px solid #ddd; font-size: 12px;">
                  ${item.cashierId?.slice(0, 5)}...
                </td>
                <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right;">
                  $${item.total.toFixed(2)}
                </td>
              </tr>
            `
              )
              .join("")}
          </table>
          <br />
          <h2 style="text-align: right;">INGRESOS TOTALES: $${totalRevenue.toFixed(
            2
          )}</h2>
        </body>
      </html>
    `;

    try {
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri);
    } catch (error) {
      Alert.alert("Error", "No se pudo crear el PDF");
    }
  };

  const formatDate = (timestamp: any) => {
    if (!timestamp) return "";
    const d = new Date(timestamp.seconds * 1000);
    return (
      d.toLocaleDateString() +
      " " +
      d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    );
  };

  const renderSaleItem = ({ item }: { item: any }) => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.dateText}>{formatDate(item.date)}</Text>
          <Text style={styles.orderId}>ID: {item.id.slice(0, 6)}</Text>
        </View>
        <Text style={styles.amount}>+ ${item.total.toFixed(2)}</Text>
      </View>
      <Text style={styles.itemsSummary}>
        {item.items
          ?.map((prod: any) => `${prod.quantity}x ${prod.name}`)
          .join(", ")}
      </Text>
      <View style={styles.footer}>
        <MaterialCommunityIcons
          name="account"
          size={14}
          color={COLORS.textSecondary}
        />
        <Text style={styles.cashierText}>
          Cajero: {item.cashierId?.slice(0, 5)}...
        </Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>HISTORIAL DE VENTAS</Text>

      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Ingresos Totales Históricos</Text>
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
          ListEmptyComponent={
            <Text style={styles.empty}>Aún no hay ventas registradas.</Text>
          }
        />
      )}

      {/* BOTÓN FLOTANTE PARA DESCARGAR PDF */}
      <TouchableOpacity style={styles.fab} onPress={generateGlobalReport}>
        <MaterialCommunityIcons name="printer" size={30} color="#000" />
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
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  dateText: { color: COLORS.textPrimary, fontWeight: "bold" },
  orderId: { color: COLORS.textSecondary, fontSize: 12 },
  amount: { color: COLORS.success, fontSize: 18, fontWeight: "bold" },

  itemsSummary: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontStyle: "italic",
    marginBottom: 8,
  },
  footer: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  cashierText: { color: "#666", fontSize: 12, marginLeft: 4 },
  empty: { color: COLORS.textSecondary, textAlign: "center", marginTop: 50 },

  // Botón Flotante para PDF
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
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
});
