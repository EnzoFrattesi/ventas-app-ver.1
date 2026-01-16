import { MaterialCommunityIcons } from "@expo/vector-icons";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from "react-native";
import { COLORS, SPACING } from "../../constants/theme";
import { db } from "../../services/firebase";

export default function AnalyticsScreen() {
  const [sales, setSales] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"DAY" | "MONTH" | "ALL">("MONTH");

  // Métricas
  const [metrics, setMetrics] = useState({
    totalRevenue: 0,
    totalDiscounts: 0,
    transactionCount: 0,
    averageTicket: 0,
    topProducts: [] as any[],
    paymentSplit: { cash: 0, qr: 0 },
  });

  useEffect(() => {
    // Traemos TODAS las ventas y filtramos en memoria (para apps pequeñas es más rápido que múltiples consultas)
    const q = query(collection(db, "sales"), orderBy("date", "desc"));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const allSales = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      setSales(allSales);
      calculateMetrics(allSales, filter);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  // Recalcular cuando cambia el filtro
  useEffect(() => {
    if (!loading) calculateMetrics(sales, filter);
  }, [filter]);

  const calculateMetrics = (data: any[], timeFilter: string) => {
    const now = new Date();

    // 1. Filtrar por fecha
    const filtered = data.filter((sale: any) => {
      if (!sale.date) return false;
      const saleDate = new Date(sale.date.seconds * 1000);

      if (timeFilter === "DAY") {
        return (
          saleDate.getDate() === now.getDate() &&
          saleDate.getMonth() === now.getMonth() &&
          saleDate.getFullYear() === now.getFullYear()
        );
      }
      if (timeFilter === "MONTH") {
        return (
          saleDate.getMonth() === now.getMonth() &&
          saleDate.getFullYear() === now.getFullYear()
        );
      }
      return true; // ALL
    });

    // 2. Calcular Totales
    let revenue = 0;
    let discounts = 0;
    let cash = 0;
    let qr = 0;
    const productMap: any = {};

    filtered.forEach((sale) => {
      revenue += sale.total;

      if (sale.paymentMethod === "QR") qr += sale.total;
      else cash += sale.total;

      // Desglosar productos y descuentos
      if (sale.items) {
        sale.items.forEach((item: any) => {
          if (item.discount) discounts += item.discount * item.quantity;

          // Contar productos para el TOP
          if (productMap[item.name]) {
            productMap[item.name] += item.quantity;
          } else {
            productMap[item.name] = item.quantity;
          }
        });
      }
    });

    // 3. Ordenar Top Productos
    const sortedProducts = Object.keys(productMap)
      .map((key) => ({ name: key, qty: productMap[key] }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5); // Top 5

    setMetrics({
      totalRevenue: revenue,
      totalDiscounts: discounts,
      transactionCount: filtered.length,
      averageTicket: filtered.length > 0 ? revenue / filtered.length : 0,
      topProducts: sortedProducts,
      paymentSplit: { cash, qr },
    });
  };

  const FilterButton = ({ title, value }: any) => (
    <TouchableOpacity
      style={[styles.filterBtn, filter === value && styles.filterBtnActive]}
      onPress={() => setFilter(value)}
    >
      <Text
        style={[styles.filterText, filter === value && styles.filterTextActive]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );

  if (loading)
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.headerTitle}>Inteligencia Financiera</Text>

      {/* Selector de Fecha */}
      <View style={styles.filterContainer}>
        <FilterButton title="Hoy" value="DAY" />
        <FilterButton title="Este Mes" value="MONTH" />
        <FilterButton title="Histórico" value="ALL" />
      </View>

      {/* Tarjetas KPI */}
      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Ingresos Brutos</Text>
          <Text style={styles.kpiValue}>
            ${metrics.totalRevenue.toFixed(2)}
          </Text>
          <MaterialCommunityIcons
            name="finance"
            size={20}
            color={COLORS.success}
            style={styles.kpiIcon}
          />
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Ticket Promedio</Text>
          <Text style={styles.kpiValue}>
            ${metrics.averageTicket.toFixed(2)}
          </Text>
          <Text style={styles.kpiSub}>por cliente</Text>
        </View>
      </View>

      <View style={styles.kpiGrid}>
        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Total Descuentos</Text>
          <Text style={[styles.kpiValue, { color: COLORS.error }]}>
            -${metrics.totalDiscounts.toFixed(2)}
          </Text>
          <Text style={styles.kpiSub}>Dinero no percibido</Text>
        </View>

        <View style={styles.kpiCard}>
          <Text style={styles.kpiLabel}>Método Favorito</Text>
          <Text style={[styles.kpiValue, { fontSize: 18 }]}>
            {metrics.paymentSplit.qr > metrics.paymentSplit.cash
              ? "QR"
              : "Efectivo"}
          </Text>
          <Text style={styles.kpiSub}>
            {metrics.paymentSplit.qr > metrics.paymentSplit.cash
              ? `${((metrics.paymentSplit.qr / metrics.totalRevenue) * 100).toFixed(0)}% del total`
              : `${((metrics.paymentSplit.cash / metrics.totalRevenue) * 100).toFixed(0)}% del total`}
          </Text>
        </View>
      </View>

      {/* Gráfico de Top Productos */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🏆 Top 5 Productos Más Vendidos</Text>
        {metrics.topProducts.map((prod, index) => {
          // Calculamos ancho de la barra
          const maxQty = metrics.topProducts[0]?.qty || 1;
          const widthPercent = (prod.qty / maxQty) * 100;

          return (
            <View key={index} style={styles.chartRow}>
              <View style={styles.chartLabelRow}>
                <Text style={styles.prodName}>
                  #{index + 1} {prod.name}
                </Text>
                <Text style={styles.prodQty}>{prod.qty} un.</Text>
              </View>
              <View style={styles.barBackground}>
                <View style={[styles.barFill, { width: `${widthPercent}%` }]} />
              </View>
            </View>
          );
        })}
        {metrics.topProducts.length === 0 && (
          <Text style={styles.emptyText}>No hay datos en este periodo.</Text>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: SPACING.m,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: COLORS.background,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "bold",
    color: COLORS.textPrimary,
    textAlign: "center",
    marginVertical: SPACING.m,
  },

  // Filtros
  filterContainer: {
    flexDirection: "row",
    backgroundColor: "#333",
    borderRadius: 12,
    padding: 4,
    marginBottom: SPACING.l,
  },
  filterBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: 10,
  },
  filterBtnActive: { backgroundColor: COLORS.surface },
  filterText: { color: COLORS.textSecondary, fontWeight: "600" },
  filterTextActive: { color: COLORS.primary, fontWeight: "bold" },

  // KPIs
  kpiGrid: { flexDirection: "row", gap: SPACING.m, marginBottom: SPACING.m },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    padding: SPACING.m,
    borderRadius: 16,
    position: "relative",
  },
  kpiLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    textTransform: "uppercase",
  },
  kpiValue: {
    color: COLORS.textPrimary,
    fontSize: 22,
    fontWeight: "bold",
    marginTop: 4,
  },
  kpiSub: { color: COLORS.textSecondary, fontSize: 10, marginTop: 2 },
  kpiIcon: { position: "absolute", top: 10, right: 10, opacity: 0.5 },

  // Chart
  section: { marginTop: SPACING.m, marginBottom: 40 },
  sectionTitle: {
    color: COLORS.primary,
    fontSize: 18,
    fontWeight: "bold",
    marginBottom: SPACING.m,
  },
  chartRow: { marginBottom: 15 },
  chartLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  prodName: { color: COLORS.textPrimary, fontWeight: "600" },
  prodQty: { color: COLORS.textSecondary },
  barBackground: {
    height: 10,
    backgroundColor: "#333",
    borderRadius: 5,
    overflow: "hidden",
  },
  barFill: { height: "100%", backgroundColor: COLORS.primary, borderRadius: 5 },
  emptyText: { color: "#666", textAlign: "center", fontStyle: "italic" },
});
