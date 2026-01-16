import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  where,
} from "firebase/firestore";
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

// --- CORRECCIÓN AQUÍ: Usamos la versión /legacy para evitar el error ---
import * as FileSystem from "expo-file-system/legacy";

import { COLORS } from "../../constants/theme";
import { auth, db } from "../../services/firebase";
import { hp, normalize, wp } from "../../utils/responsive";

export default function DailyClosingScreen() {
  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Estadísticas
  const [totalDay, setTotalDay] = useState(0);
  const [totalCash, setTotalCash] = useState(0);
  const [totalQR, setTotalQR] = useState(0);
  const [totalDiscounts, setTotalDiscounts] = useState(0);

  const [lastClosingDate, setLastClosingDate] = useState<Date | null>(null);

  useEffect(() => {
    loadShiftSales();
  }, []);

  const loadShiftSales = async () => {
    setLoading(true);
    try {
      const userId = auth.currentUser?.uid;
      if (!userId) return;

      // 1. Buscar último cierre
      const closingsRef = collection(db, "closings");
      const qClosing = query(
        closingsRef,
        where("cashierId", "==", userId),
        orderBy("date", "desc"),
        limit(1),
      );

      const closingSnap = await getDocs(qClosing);
      let startTime = new Date(0);

      if (!closingSnap.empty) {
        const lastClosingData = closingSnap.docs[0].data();
        startTime = lastClosingData.date.toDate();
        setLastClosingDate(startTime);
      } else {
        setLastClosingDate(null);
      }

      // 2. Buscar ventas nuevas
      const salesRef = collection(db, "sales");
      const qSales = query(
        salesRef,
        where("cashierId", "==", userId),
        where("date", ">", startTime),
        orderBy("date", "desc"),
      );

      const querySnapshot = await getDocs(qSales);
      const salesData = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setSales(salesData);

      // 3. Calcular Totales
      let tDay = 0;
      let tCash = 0;
      let tQR = 0;
      let tDisc = 0;

      salesData.forEach((sale: any) => {
        if (sale.status === "cancelled") return;

        tDay += sale.total;

        if (sale.paymentMethod === "QR") {
          tQR += sale.total;
        } else {
          tCash += sale.total;
        }

        if (sale.items) {
          sale.items.forEach((item: any) => {
            if (item.discount) {
              tDisc += item.discount;
            }
          });
        }
      });

      setTotalDay(tDay);
      setTotalCash(tCash);
      setTotalQR(tQR);
      setTotalDiscounts(tDisc);
    } catch (error) {
      console.error("Error cargando ventas:", error);
      Alert.alert("Error", "No se pudieron cargar los datos del turno.");
    } finally {
      setLoading(false);
    }
  };

  const handleClosingAction = () => {
    if (sales.length === 0) {
      Alert.alert("Turno Vacío", "No hay ventas nuevas para cerrar.");
      return;
    }

    Alert.alert(
      "Cerrar Caja",
      "¿Deseas generar el reporte y REINICIAR los contadores?",
      [
        { text: "Cancelar", style: "cancel" },
        { text: "Sí, Cerrar Caja", onPress: performClosing },
      ],
    );
  };

  const performClosing = async () => {
    try {
      await generatePDF();

      await addDoc(collection(db, "closings"), {
        cashierId: auth.currentUser?.uid,
        date: serverTimestamp(),
        totalCollected: totalDay,
        cash: totalCash,
        qr: totalQR,
        discounts: totalDiscounts,
        salesCount: sales.length,
      });

      Alert.alert("Cierre Exitoso", "Turno cerrado correctamente.");
      loadShiftSales();
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "Hubo un problema al guardar el cierre.");
    }
  };

  const generatePDF = async () => {
    const now = new Date();
    const dateStr = now.toLocaleString();
    const startStr = lastClosingDate
      ? lastClosingDate.toLocaleString()
      : "Inicio Histórico";

    const html = `
      <html>
        <body style="font-family: Helvetica; padding: 30px; color: #333;">
          <h1 style="text-align: center;">REPORTE DE CIERRE DE CAJA</h1>
          <p style="text-align: center; color: #666; font-size: 12px;">Desde: ${startStr} <br/> Hasta: ${dateStr}</p>
          
          <div style="border: 1px solid #ccc; padding: 15px; background-color: #f9f9f9; margin: 20px 0;">
            <h3>RESUMEN DEL TURNO</h3>
            <p>Ventas en Efectivo: <strong>$${totalCash.toFixed(2)}</strong></p>
            <p>Ventas con QR: <strong>$${totalQR.toFixed(2)}</strong></p>
            <hr/>
            <p>Total Descuentos: <span style="color: red;">-$${totalDiscounts.toFixed(2)}</span></p>
            <h2 style="text-align: right;">TOTAL RECAUDADO: $${totalDay.toFixed(2)}</h2>
          </div>

          <table style="width: 100%; border-collapse: collapse; font-size: 12px;">
            <tr style="background-color: #333; color: #fff;">
              <th style="padding: 8px;">Hora</th>
              <th style="padding: 8px;">Estado</th>
              <th style="padding: 8px;">Método</th>
              <th style="padding: 8px; text-align: right;">Total</th>
            </tr>
            ${sales
              .map((sale: any) => {
                const isCancelled = sale.status === "cancelled";
                const rowStyle = isCancelled
                  ? "color: #aaa; text-decoration: line-through;"
                  : "";
                const statusText = isCancelled
                  ? '<span style="color:red; font-weight:bold;">CANCELADO</span>'
                  : "OK";

                return `
              <tr style="${rowStyle}">
                <td style="padding: 8px; border-bottom: 1px solid #ddd;">
                  ${sale.date ? new Date(sale.date.seconds * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "-"}
                </td>
                <td style="padding: 8px; border-bottom: 1px solid #ddd;">${statusText}</td>
                <td style="padding: 8px; border-bottom: 1px solid #ddd;">${sale.paymentMethod || "EFECTIVO"}</td>
                <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right;">$${sale.total.toFixed(2)}</td>
              </tr>
            `;
              })
              .join("")}
          </table>
          <p style="text-align: center; margin-top: 30px;">Cajero ID: ${auth.currentUser?.uid?.slice(0, 5)}</p>
        </body>
      </html>
    `;

    try {
      // 1. Crear el PDF
      const { uri } = await Print.printToFileAsync({ html });

      // 2. Generar nombre personalizado: Cierre_DD-MM-YYYY_HH-mm.pdf
      const day = String(now.getDate()).padStart(2, "0");
      const month = String(now.getMonth() + 1).padStart(2, "0");
      const year = now.getFullYear();
      const hour = String(now.getHours()).padStart(2, "0");
      const minute = String(now.getMinutes()).padStart(2, "0");

      const fileName = `Cierre_${day}-${month}-${year}_${hour}-${minute}.pdf`;

      // 3. Renombrar (Mover) usando la librería legacy
      const newUri = FileSystem.documentDirectory + fileName;
      await FileSystem.moveAsync({
        from: uri,
        to: newUri,
      });

      // 4. Compartir
      await Sharing.shareAsync(newUri, {
        mimeType: "application/pdf",
        dialogTitle: fileName,
        UTI: "com.adobe.pdf",
      });
    } catch (error) {
      console.error(error);
      Alert.alert("Error", "No se pudo generar el PDF");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Cierre de Turno</Text>

      <Text style={styles.date}>
        Desde: {lastClosingDate ? lastClosingDate.toLocaleString() : "Inicio"}
      </Text>

      <View style={styles.statsContainer}>
        <View style={[styles.statCard, { backgroundColor: "#1E1E1E" }]}>
          <Text style={styles.statLabel}>Efectivo</Text>
          <Text style={styles.statValue}>${totalCash.toFixed(2)}</Text>
        </View>
        <View style={[styles.statCard, { backgroundColor: "#1E1E1E" }]}>
          <Text style={styles.statLabel}>QR</Text>
          <Text style={styles.statValue}>${totalQR.toFixed(2)}</Text>
        </View>
        <View
          style={[
            styles.statCard,
            { backgroundColor: "#330000", borderColor: "red", borderWidth: 1 },
          ]}
        >
          <Text style={[styles.statLabel, { color: "#ffcccc" }]}>
            Descuentos
          </Text>
          <Text style={[styles.statValue, { color: "#ff5555" }]}>
            -${totalDiscounts.toFixed(2)}
          </Text>
        </View>
      </View>

      <View style={styles.totalBanner}>
        <Text style={styles.totalBannerText}>
          TOTAL EN CAJA: ${totalDay.toFixed(2)}
        </Text>
      </View>

      <Text style={styles.subtitle}>Movimientos del Turno</Text>

      {loading ? (
        <ActivityIndicator size="large" color={COLORS.primary} />
      ) : (
        <FlatList
          data={sales}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingBottom: hp(15) }}
          renderItem={({ item }) => {
            const isCancelled = item.status === "cancelled";
            return (
              <View style={[styles.row, isCancelled && styles.cancelledRow]}>
                <View>
                  <Text
                    style={[styles.rowTime, isCancelled && { color: "#aaa" }]}
                  >
                    {item.date
                      ? new Date(item.date.seconds * 1000).toLocaleTimeString(
                          [],
                          { hour: "2-digit", minute: "2-digit" },
                        )
                      : "--:--"}
                  </Text>

                  {isCancelled ? (
                    <Text style={styles.cancelledText}>CANCELADO</Text>
                  ) : (
                    <View
                      style={[
                        styles.methodTag,
                        item.paymentMethod === "QR"
                          ? { backgroundColor: "#2b2b40" }
                          : { backgroundColor: "#2b402b" },
                      ]}
                    >
                      <Text
                        style={{
                          color: "#fff",
                          fontSize: 10,
                          fontWeight: "bold",
                        }}
                      >
                        {item.paymentMethod || "EFECTIVO"}
                      </Text>
                    </View>
                  )}
                </View>

                <Text
                  style={[
                    styles.rowAmount,
                    isCancelled && {
                      color: "#aaa",
                      textDecorationLine: "line-through",
                    },
                  ]}
                >
                  + ${item.total.toFixed(2)}
                </Text>
              </View>
            );
          }}
          ListEmptyComponent={
            <Text style={styles.empty}>Caja en 0. Sin movimientos nuevos.</Text>
          }
        />
      )}

      <TouchableOpacity style={styles.printBtn} onPress={handleClosingAction}>
        <MaterialCommunityIcons
          name="content-save-check"
          size={24}
          color="#000"
          style={{ marginRight: 10 }}
        />
        <Text style={styles.btnText}>CERRAR CAJA Y GENERAR PDF</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background, padding: wp(4) },
  title: {
    fontSize: normalize(24),
    color: COLORS.primary,
    fontWeight: "bold",
    textAlign: "center",
    marginTop: hp(2),
  },
  date: {
    fontSize: normalize(12),
    color: COLORS.textSecondary,
    textAlign: "center",
    marginBottom: hp(2),
  },

  statsContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: hp(2),
  },
  statCard: {
    flex: 1,
    padding: 10,
    borderRadius: 8,
    alignItems: "center",
    marginHorizontal: 4,
  },
  statLabel: {
    color: COLORS.textSecondary,
    fontSize: normalize(10),
    textTransform: "uppercase",
  },
  statValue: {
    color: "#fff",
    fontSize: normalize(16),
    fontWeight: "bold",
    marginTop: 4,
  },

  totalBanner: {
    backgroundColor: COLORS.primary,
    padding: 15,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: hp(3),
  },
  totalBannerText: {
    color: "#000",
    fontWeight: "bold",
    fontSize: normalize(20),
  },

  subtitle: {
    color: COLORS.textPrimary,
    fontSize: normalize(18),
    fontWeight: "bold",
    marginBottom: hp(2),
  },

  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#1E1E1E",
    padding: wp(4),
    borderRadius: 8,
    marginBottom: hp(1),
  },
  cancelledRow: {
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "#333",
  },
  rowTime: { color: COLORS.textPrimary, fontWeight: "bold", marginBottom: 4 },
  methodTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: "flex-start",
  },
  rowAmount: {
    color: COLORS.success,
    fontWeight: "bold",
    fontSize: normalize(16),
  },
  cancelledText: { color: COLORS.error, fontSize: 10, fontWeight: "bold" },

  empty: { color: COLORS.textSecondary, textAlign: "center", marginTop: 20 },

  printBtn: {
    position: "absolute",
    bottom: hp(3),
    left: wp(5),
    right: wp(5),
    backgroundColor: COLORS.primary,
    height: hp(7),
    borderRadius: 12,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
  },
  btnText: { color: "#000", fontWeight: "bold", fontSize: normalize(14) },
});
