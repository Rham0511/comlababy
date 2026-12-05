import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'

const studentWorkspacePaths = new Set([
  '/student-dashboard',
  '/student-profile',
  '/my-pc-station',
  '/student-audit-history',
  '/student-borrow-equipment',
  '/student-my-requests',
  '/student-report-issue',
  '/student-report-equipment',
  '/student/borrow-equipment',
  '/student/dashboard',
  '/student/my-requests',
  '/student/report-issue',
  '/student/report-damage',
  '/report-issue',
  '/report-equipment-issue',
])

const authFlowPaths = new Set([
  '/check-your-email',
  '/forgot-password',
  '/reset-password',
  '/verify-otp',
  '/verify-result',
])

function bypassStudentWorkspace(request: { method?: string; url?: string }) {
  const pathname = request.url?.split('?')[0]
  return request.method === 'GET' && pathname && studentWorkspacePaths.has(pathname)
    ? '/index.html'
    : undefined
}

function bypassAuthFlow(request: { method?: string; url?: string }) {
  const pathname = request.url?.split('?')[0]
  return request.method === 'GET' && pathname && authFlowPaths.has(pathname)
    ? '/index.html'
    : undefined
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
      '/auth': 'http://localhost:3000',
      '/login': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/login') {
            return '/index.html'
          }
        },
      },
      '/register': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/register') {
            return '/index.html'
          }
        },
      },
      '/logout': 'http://localhost:3000',
      '/forgot-password': {
        target: 'http://localhost:3000',
        bypass: bypassAuthFlow,
      },
      '/reset-password': {
        target: 'http://localhost:3000',
        bypass: bypassAuthFlow,
      },
      '/verify-otp': {
        target: 'http://localhost:3000',
        bypass: bypassAuthFlow,
      },
      '/check-your-email': {
        target: 'http://localhost:3000',
        bypass: bypassAuthFlow,
      },
      '/verify-result': {
        target: 'http://localhost:3000',
        bypass: bypassAuthFlow,
      },
      '/resend-otp': 'http://localhost:3000',
      '/verify-email': 'http://localhost:3000',
      '/dashboard': 'http://localhost:3000',
      '/student': {
        target: 'http://localhost:3000',
        bypass: bypassStudentWorkspace,
      },
      '/student-dashboard': {
        target: 'http://localhost:3000',
        bypass: bypassStudentWorkspace,
      },
      '/student-audit-history': {
        target: 'http://localhost:3000',
        bypass: bypassStudentWorkspace,
      },
      '/my-pc-station': {
        target: 'http://localhost:3000',
        bypass: bypassStudentWorkspace,
      },
      '/faculty-dashboard': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/faculty-dashboard') return '/index.html'
        },
      },
      '/faculty-laboratory-schedules': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/faculty-laboratory-schedules') return '/index.html'
        },
      },
      '/faculty-mir-items': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/faculty-mir-items') return '/index.html'
        },
      },
      '/faculty-borrow-equipment': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/faculty-borrow-equipment') return '/index.html'
        },
      },
      '/faculty-report-equipment': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/faculty-report-equipment') return '/index.html'
        },
      },
      '/faculty-audit-history': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/faculty-audit-history') return '/index.html'
        },
      },
      '/admin-dashboard': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/admin-dashboard') {
            return '/index.html'
          }
        },
      },
      '/attendance': {
        target: 'http://localhost:3000',
        bypass: (request: { method?: string; url?: string }) => {
          const pathname = request.url?.split('?')[0]
          const query = request.url?.split('?')[1] || ''
          if (request.method === 'GET' && pathname === '/attendance' && !new URLSearchParams(query).has('token')) {
            return '/index.html'
          }
        },
      },
      '/page/computer-labs': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/page/computer-labs') {
            return '/index.html'
          }
        },
      },
      '/page/reports': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/page/reports') {
            return '/index.html'
          }
        },
      },
      '/page/audit-logs': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/page/audit-logs') {
            return '/index.html'
          }
        },
      },
      '/admin/equipment-availability': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/admin/equipment-availability') {
            return '/index.html'
          }
        },
      },
      '/admin/borrow-equipment': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/admin/borrow-equipment') {
            return '/index.html'
          }
        },
      },
      '/archived-records': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/archived-records') {
            return '/index.html'
          }
        },
      },
      '/admin-profile': 'http://localhost:3000',
      '/admin-facilities': 'http://localhost:3000',
      '/admin-faculty-management': 'http://localhost:3000',
      '/faculty-management': 'http://localhost:3000',
      '/admin-users': 'http://localhost:3000',
      '/admin-user-management': 'http://localhost:3000',
      '/maintenance-monitoring': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/maintenance-monitoring') {
            return '/index.html'
          }
        },
      },
      '/equipment-inventory': 'http://localhost:3000',
      '/equipment-assignment': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/equipment-assignment') {
            return '/index.html'
          }
        },
      },
      '/equipment-availability': 'http://localhost:3000',
      '/borrow-equipment': 'http://localhost:3000',
      '/technician-accomplishments': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/technician-accomplishments') {
            return '/index.html'
          }
        },
      },
      '/maintenance-reports': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/maintenance-reports') {
            return '/index.html'
          }
        },
      },
      '/user-management': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/user-management') {
            return '/index.html'
          }
        },
      },
      '/page/facilities': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/page/facilities') {
            return '/index.html'
          }
        },
      },
      '/page': 'http://localhost:3000',
      '/technician-dashboard': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/technician-dashboard') {
            return '/index.html'
          }
        },
      },
      '/technician-profile': {
        target: 'http://localhost:3000',
        bypass: (request) => {
          if (request.method === 'GET' && request.url?.split('?')[0] === '/technician-profile') {
            return '/index.html'
          }
        },
      },
      '/equipment': 'http://localhost:3000',
      '/pc-station': 'http://localhost:3000',
      '/images': 'http://localhost:3000',
      '/css': 'http://localhost:3000',
      '/js': 'http://localhost:3000',
      '/privacy-policy.html': 'http://localhost:3000',
      '/terms-of-service.html': 'http://localhost:3000',
      '/service-worker.js': 'http://localhost:3000',
      '/manifest.webmanifest': 'http://localhost:3000',
      '/favicon.ico': 'http://localhost:3000',
    },
  },
})
