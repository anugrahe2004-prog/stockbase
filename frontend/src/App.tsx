import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './layouts/AppLayout'
import { ArchitecturePage, DistributedPage, QueryProcessingPage, SecurityPage, TransactionsPage, XmlEngineeringPage } from './pages/engineering/EngineeringPages'
import { HistoryPage, OverviewPage, ProductsPage, ReportsPage, StockPage, SuppliersPage, WarehousesPage } from './pages/inventory/InventoryPages'

export default function App() {
  return <Routes>
    <Route element={<AppLayout/>}>
      <Route index element={<OverviewPage/>}/>
      <Route path="products" element={<ProductsPage/>}/>
      <Route path="stock" element={<StockPage/>}/>
      <Route path="warehouses" element={<WarehousesPage/>}/>
      <Route path="history" element={<HistoryPage/>}/>
      <Route path="suppliers" element={<SuppliersPage/>}/>
      <Route path="reports" element={<ReportsPage/>}/>
      <Route path="lab" element={<QueryProcessingPage/>}/>
      <Route path="security" element={<SecurityPage/>}/>
      <Route path="architecture" element={<ArchitecturePage/>}/>
      <Route path="distributed" element={<DistributedPage/>}/>
      <Route path="xml" element={<XmlEngineeringPage/>}/>
      <Route path="transactions" element={<TransactionsPage/>}/>
      <Route path="*" element={<Navigate to="/" replace/>}/>
    </Route>
  </Routes>
}
