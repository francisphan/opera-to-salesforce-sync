# Integración OPERA a Salesforce - Comparación de Enfoques de Despliegue

**Versión del Documento:** 1.0
**Fecha:** Febrero 2026
**Audiencia:** Equipos de Operaciones y TI

---

## Resumen Ejecutivo

Este documento compara dos enfoques para sincronizar datos de OPERA PMS con Salesforce:

1. **Enfoque Basado en Archivos**: Ejecutable que corre en el servidor OPERA y procesa exportaciones por lotes
2. **Enfoque OXI Webhook**: Integración en tiempo real en la nube usando AWS Lambda

Ambos enfoques logran el mismo objetivo de negocio (sincronizar datos de huéspedes/reservaciones con Salesforce) pero difieren significativamente en arquitectura, complejidad de despliegue, costo y latencia.

---

## Tabla de Comparación Rápida

| Factor | Enfoque Basado en Archivos | Enfoque OXI Webhook |
|--------|---------------------------|---------------------|
| **Latencia de Sincronización** | 2-4 horas (lotes) | Tiempo real (< 5 segundos) |
| **Infraestructura** | Solo servidor OPERA | AWS (Lambda, SQS, CloudWatch) |
| **Costo Mensual** | $0 | ~$8-10/mes (servicios AWS) |
| **Licencia OPERA Requerida** | Estándar (sin OXI) | Licencia OXI requerida |
| **Complejidad de Configuración** | Moderada | Baja |
| **Mantenimiento Continuo** | Bajo | Muy Bajo (serverless) |
| **Escalabilidad** | Limitada por frecuencia de lotes | Automática (serverless) |
| **Recuperación de Errores** | Reintento manual de archivos fallidos | Automática con DLQ |
| **Requisitos de Red** | Acceso a Internet desde servidor | OPERA debe alcanzar AWS |

---

## Enfoque 1: Ejecutable Basado en Archivos en Servidor OPERA

### Descripción General

Una aplicación ejecutable independiente corre directamente en el servidor OPERA (o cualquier servidor Windows con acceso a los archivos de exportación de OPERA). La aplicación monitorea un directorio designado para archivos de exportación por lotes creados por la función de exportación programada de OPERA.

### Diagrama de Arquitectura

```
Servidor OPERA PMS
    ↓
Exportación Programada (Cada 2-4 horas)
    ↓
Directorio de Exportación (C:\OPERA\Exports\)
    ↓
Observador de Archivos (opera-sync.exe)
    ↓
Parsear y Transformar (CSV/XML → JSON)
    ↓
API Salesforce (HTTPS)
    ↓
Registros de Cuentas en Salesforce
```

**Flujo de Archivos:**
```
Archivo Nuevo → EXPORT_DIR/ → Procesando → Éxito → PROCESSED_DIR/
                                         → Fallo → FAILED_DIR/ + Alerta por Email
```

### Componentes

#### 1. Configuración del Servidor OPERA
- **Programación de Exportación OPERA**: Configurar OPERA para exportar datos de reservaciones/huéspedes a un directorio específico
- **Formato de Exportación**: CSV o XML (ambos soportados)
- **Frecuencia de Exportación**: Típicamente cada 2-4 horas (configurable en OPERA)
- **Ubicación de Exportación**: Directorio local (ej., `C:\OPERA\Exports\Reservations\`)

#### 2. Aplicación de Sincronización
- **Tipo**: Ejecutable independiente de Windows (`opera-sync.exe`) O script Node.js
- **Tamaño**: ~80 MB (incluye runtime de Node.js si usa .exe)
- **Instalación**: Copiar archivo único + configuración al servidor
- **Servicio**: Corre como Servicio de Windows (inicia automáticamente con el servidor)

#### 3. Estructura de Directorios
```
C:\OPERA\Sync\
├── opera-sync.exe          # Ejecutable principal
├── .env                    # Archivo de configuración
└── logs/
    ├── opera-sync.log      # Log de actividad
    └── opera-sync-errors.log

C:\OPERA\Exports\
├── Reservations/           # Nuevas exportaciones aparecen aquí
├── Processed/              # Archivos exitosos movidos aquí
└── Failed/                 # Archivos fallidos movidos aquí
```

### Pasos de Despliegue

#### Prerrequisitos
- Windows Server (2012+ o posterior) con acceso de red a Salesforce
- Acceso al servidor OPERA o unidad de red compartida con archivos de exportación
- Aplicación Conectada de Salesforce configurada con OAuth 2.0
- Acceso de administrador para configurar Servicio de Windows

#### Paso 1: Configurar Exportaciones OPERA
```powershell
# En OPERA PMS:
# 1. Navegar a Configuración del Sistema → Interfaces → Exportación de Archivos
# 2. Crear nueva definición de exportación:
#    - Nombre: "Exportación de Reservaciones para Salesforce"
#    - Formato: CSV o XML
#    - Campos: ReservationID, GuestName, Email, Phone, CheckIn, CheckOut, etc.
#    - Destino: C:\OPERA\Exports\Reservations\
#    - Programación: Cada 4 horas (o según necesidad)
# 3. Guardar y habilitar la exportación
```

#### Paso 2: Obtener Credenciales de Salesforce
```bash
# En máquina de desarrollo:
cd opera-file-sync/
npm install
node get-refresh-token.js

# Seguir las indicaciones para autenticarse
# Copiar las credenciales mostradas
```

**Recibirá:**
- `SF_CLIENT_ID`
- `SF_CLIENT_SECRET`
- `SF_REFRESH_TOKEN`
- `SF_INSTANCE_URL`

#### Paso 3: Configurar la Aplicación
```powershell
# Crear archivo de configuración
notepad C:\OPERA\Sync\.env
```

**Configuración mínima (.env):**
```ini
# Credenciales de Salesforce
SF_INSTANCE_URL=https://your-instance.salesforce.com
SF_CLIENT_ID=3MVG9...
SF_CLIENT_SECRET=A1B2C3...
SF_REFRESH_TOKEN=5Aep861...

# Configuración de Directorios
EXPORT_DIR=C:\OPERA\Exports\Reservations
PROCESSED_DIR=C:\OPERA\Exports\Processed
FAILED_DIR=C:\OPERA\Exports\Failed

# Procesamiento de Archivos
FILE_FORMAT=auto
SYNC_MODE=upsert
SF_EXTERNAL_ID_FIELD=Opera_Reservation_Id__c
BATCH_SIZE=200

# Registro de Logs
LOG_LEVEL=warn

# Notificaciones por Email (Opcional)
EMAIL_ENABLED=true
SMTP_HOST=smtp.gmail.com
SMTP_USER=notificaciones@suempresa.com
SMTP_PASSWORD=su-contraseña-app
EMAIL_TO=equipo-ti@suempresa.com

# Manejo de Errores
ERROR_THRESHOLD=3
ERROR_NOTIFICATION_THROTTLE=15
```

#### Paso 4: Actualizar Mapeos de Campos
```javascript
// Editar parsers para que coincidan con su formato de exportación OPERA
// Archivo: src/parsers/csv-parser.js (o xml-parser.js)

function transformRecord(row) {
  return {
    // Mapear campos OPERA → campos Salesforce
    Opera_Reservation_Id__c: row['RESERVATION_ID'],
    Name: row['GUEST_NAME'],
    Email__c: row['EMAIL'],
    Phone: row['PHONE_NUMBER'],
    // ... mapeos adicionales
  };
}
```

**Crítico:** Los mapeos de campos deben coincidir con su formato de exportación OPERA y esquema de objetos Salesforce.

#### Paso 5: Construir Ejecutable (si usa .exe)
```powershell
# En máquina de desarrollo
npm run build:exe

# Copiar al servidor
copy dist\opera-sync.exe \\OPERA-SERVER\C$\OPERA\Sync\
```

#### Paso 6: Probar la Aplicación
```powershell
# Prueba manual
cd C:\OPERA\Sync
.\opera-sync.exe

# Colocar archivo de prueba
copy samples\sample-export.csv C:\OPERA\Exports\Reservations\

# Verificar procesamiento
# Revisar logs\opera-sync.log
# Revisar Salesforce para nuevos registros
```

#### Paso 7: Instalar como Servicio de Windows
```powershell
# Descargar NSSM (Non-Sucking Service Manager)
# https://nssm.cc/download

# Instalar servicio
nssm install OperaSalesforceSync "C:\OPERA\Sync\opera-sync.exe"
nssm set OperaSalesforceSync AppDirectory "C:\OPERA\Sync"
nssm set OperaSalesforceSync DisplayName "Sincronización OPERA a Salesforce"
nssm set OperaSalesforceSync Description "Sincroniza exportaciones de OPERA a Salesforce"
nssm set OperaSalesforceSync Start SERVICE_AUTO_START

# Configurar recuperación del servicio
nssm set OperaSalesforceSync AppExit Default Restart
nssm set OperaSalesforceSync AppRestartDelay 5000

# Iniciar servicio
nssm start OperaSalesforceSync

# Verificar estado del servicio
sc query OperaSalesforceSync
```

### Operaciones Continuas

#### Monitoreo
**Archivos de Log:**
```powershell
# Ver actividad reciente
Get-Content C:\OPERA\Sync\logs\opera-sync.log -Tail 50 -Wait

# Ver solo errores
Get-Content C:\OPERA\Sync\logs\opera-sync-errors.log -Tail 20
```

**Alertas por Email:** Notificaciones automáticas para:
- Procesamiento de archivos fallido (después de 3 errores consecutivos)
- Fallos de conexión a Salesforce
- Recuperación del servicio

**Visor de Eventos de Windows:**
- Eventos de inicio/detención del servicio
- Caídas de la aplicación

#### Tareas de Mantenimiento
**Diarias:**
- Monitorear alertas de email para errores
- Revisar directorio de archivos fallidos

**Semanales:**
- Verificar tamaño de archivos de log (rotar si es necesario)
- Verificar que el servicio está corriendo: `sc query OperaSalesforceSync`

**Mensuales:**
- Revisar conteo de archivos procesados
- Limpiar archivos antiguos del directorio Processed
- Probar conectividad con Salesforce

**Trimestrales:**
- Rotar token de actualización de Salesforce (si es necesario)
- Revisar y optimizar mapeos de campos

#### Solución de Problemas

**Problema: Archivos no se están procesando**
```powershell
# Verificar estado del servicio
sc query OperaSalesforceSync

# Si está detenido, reiniciar
nssm restart OperaSalesforceSync

# Revisar logs para errores
Get-Content C:\OPERA\Sync\logs\opera-sync-errors.log -Tail 50
```

**Problema: Errores de autenticación con Salesforce**
```powershell
# Re-obtener credenciales
node get-refresh-token.js

# Actualizar archivo .env
notepad C:\OPERA\Sync\.env

# Reiniciar servicio
nssm restart OperaSalesforceSync
```

**Problema: No se crean registros en Salesforce**
- Verificar que los mapeos de campos coincidan con el formato de exportación OPERA
- Revisar que el objeto Salesforce tenga todos los campos requeridos
- Revisar logs para mensajes de error específicos
- Probar con archivo de muestra que contenga datos válidos conocidos

### Análisis de Costos

**Costos de Infraestructura:**
- Servidor OPERA: $0 (existente)
- Software adicional: $0 (gratis/código abierto)
- Servicios AWS: $0 (no se usa)

**Costos de Licencias:**
- OPERA: $0 (usa función de exportación estándar)
- API Salesforce: $0 (incluida con licencias)

**Tiempo del Personal:**
- Configuración inicial: 4-6 horas
- Mantenimiento mensual: 1-2 horas

**Costo Mensual Total: $0**

---

## Enfoque 2: OXI Webhook con AWS Lambda

### Descripción General

El OXI de OPERA (OPERA Exchange Interface) envía mensajes XML directamente a una URL de Función Lambda de AWS en tiempo real conforme ocurren los eventos. AWS Lambda procesa el XML, pone los mensajes en cola en SQS, y otra función Lambda sincroniza con Salesforce.

### Diagrama de Arquitectura

```
OPERA PMS (OXI)
    ↓
HTTP POST (XML)
    ↓
URL de Función Lambda AWS
    ↓
Función Lambda Receptora
    ├── Parsear XML de OXI
    ├── Validar firma
    └── Poner en cola en SQS
        ↓
    Cola SQS (opera-events-queue)
        ↓
    Función Lambda Procesadora
        ├── Sacar mensajes de cola
        ├── Transformar datos
        └── Upsert a Salesforce
            ↓
        Registros de Cuentas en Salesforce

    [Mensajes Fallidos → DLQ → Alarma CloudWatch → SNS → Email]
```

### Componentes

#### 1. Configuración de OPERA OXI
- **Licencia OXI**: Requerida (verificar con proveedor de Oracle/OPERA)
- **Configuración de Sistema Externo**: Configurar endpoint AWS como sistema externo
- **Eventos de Negocio**: Seleccionar eventos a activar (nueva reservación, actualización, check-in, etc.)
- **Formato de Mensaje**: XML estándar OTA
- **Método de Entrega**: HTTP POST a URL de Función Lambda

#### 2. Infraestructura AWS
**Funciones Lambda:**
- **ReceiverFunction**: Recibe webhooks OXI, parsea XML, pone en cola en SQS
- **ProcessorFunction**: Procesa mensajes SQS, sincroniza con Salesforce

**Colas SQS:**
- **Cola Principal**: Almacena eventos entre receptor y procesador
- **Cola de Mensajes Muertos**: Captura mensajes fallidos después de agotar reintentos

**Servicios de Soporte:**
- **URL de Función Lambda**: Endpoint HTTPS público para que OXI envíe POST
- **CloudWatch Logs**: Registro centralizado para todas las invocaciones Lambda
- **Alarmas CloudWatch**: Alerta sobre errores y mensajes en DLQ
- **Tema SNS**: Notificaciones por email para alarmas
- **Secrets Manager**: Almacenamiento seguro para credenciales de Salesforce y OXI
- **KMS**: Encriptación para secretos

#### 3. Infraestructura como Código
- **Plantilla SAM** (`template.yaml`): Define todos los recursos AWS
- **Despliegue**: Automatizado vía AWS SAM CLI

### Pasos de Despliegue

#### Prerrequisitos
- Cuenta AWS con acceso administrativo
- AWS CLI instalado y configurado
- AWS SAM CLI instalado
- Licencia OXI de OPERA y acceso a configuración
- Aplicación Conectada de Salesforce configurada con OAuth 2.0
- Conectividad de red: Servidor OPERA → AWS (HTTPS saliente)

#### Paso 1: Configurar OAuth de Salesforce
```bash
# Seguir Flujo JWT Bearer o Flujo de Token de Actualización
# Ver docs/OAUTH_CREDENTIALS.md para pasos detallados

# Necesitará:
# - URL de Instancia de Salesforce
# - ID de Cliente (Clave de Consumidor)
# - Secreto de Cliente
# - Clave Privada (JWT) O Token de Actualización
```

#### Paso 2: Almacenar Credenciales en AWS Secrets Manager
```bash
# Navegar al directorio del proyecto
cd opera-to-salesforce-sync/

# Ejecutar script de configuración
chmod +x scripts/setup-secrets.sh
./scripts/setup-secrets.sh us-east-1

# Seguir indicaciones para ingresar:
# - Credenciales de Salesforce
# - Clave de firma de webhook OXI (opcional)
```

**Crea dos secretos:**
- `opera-sync/salesforce`: Credenciales OAuth de Salesforce
- `opera-sync/opera`: Clave de firma de webhook OXI

#### Paso 3: Construir y Desplegar Infraestructura AWS
```bash
# Instalar dependencias
npm install

# Construir código TypeScript
npm run build

# Construir aplicación SAM
sam build

# Desplegar (primera vez - guiado)
sam deploy --guided

# Indicaciones de despliegue:
# - Stack name: opera-salesforce-sync
# - AWS Region: us-east-1 (o su región preferida)
# - SalesforceSecretName: opera-sync/salesforce
# - OperaSecretName: opera-sync/opera
# - AlertEmails: equipo-ti@suempresa.com,ops@suempresa.com
# - Confirm changeset: y
# - Allow IAM role creation: y
```

**El despliegue crea:**
- 2 funciones Lambda
- 2 colas SQS (principal + DLQ)
- URL de Función Lambda (endpoint público)
- Grupos de logs CloudWatch
- Alarmas CloudWatch
- Tema SNS para alertas
- Roles y políticas IAM

**Salidas del despliegue:**
```
Salidas de CloudFormation:
  WebhookUrl: https://abc123xyz.lambda-url.us-east-1.on.aws/
  ReceiverFunctionName: opera-webhook-receiver
  ProcessorFunctionName: opera-salesforce-processor
  QueueUrl: https://sqs.us-east-1.amazonaws.com/.../opera-events-queue
```

**Guarde el WebhookUrl** - lo necesitará para la configuración de OPERA.

#### Paso 4: Configurar OPERA OXI
```
# En Configuración del Sistema de OPERA:

1. Navegar a: Configuración → Interfaces → OXI

2. Crear Sistema Externo:
   - Código de Sistema: SALESFORCE
   - Descripción: Integración con Salesforce
   - Tipo de Interfaz: OXI
   - Método de Comunicación: POST
   - URL POST: https://abc123xyz.lambda-url.us-east-1.on.aws/
   - Content-Type: application/xml
   - Autenticación: Ninguna (o configurar firma si se usa)

3. Configurar Eventos de Negocio:
   - Reservación Creada → Enviar a SALESFORCE
   - Reservación Actualizada → Enviar a SALESFORCE
   - Check-In → Enviar a SALESFORCE
   - Check-Out → Enviar a SALESFORCE
   - Perfil Actualizado → Enviar a SALESFORCE

4. Configurar Formato de Mensaje:
   - Formato: XML OTA (OpenTravel Alliance)
   - Versión: 2003B o posterior
   - Incluir todos los campos de huésped/reservación necesarios

5. Guardar y Habilitar
```

#### Paso 5: Probar la Integración
```bash
# Obtener la URL del webhook de las salidas del despliegue
WEBHOOK_URL=$(aws cloudformation describe-stacks \
  --stack-name opera-salesforce-sync \
  --query 'Stacks[0].Outputs[?OutputKey==`WebhookUrl`].OutputValue' \
  --output text)

# Enviar XML de prueba
curl -X POST $WEBHOOK_URL \
  -H "Content-Type: application/xml" \
  -d '<?xml version="1.0" encoding="UTF-8"?>
<OTA_HotelResNotifRQ xmlns="http://www.opentravel.org/OTA/2003/05">
  <HotelReservations>
    <HotelReservation ResStatus="reserved">
      <ResGlobalInfo>
        <HotelReservationIDs>
          <HotelReservationID ResID_Value="TEST12345"/>
        </HotelReservationIDs>
      </ResGlobalInfo>
      <ResGuests>
        <ResGuest>
          <Profiles>
            <ProfileInfo>
              <Profile>
                <Customer>
                  <PersonName>
                    <GivenName>Juan</GivenName>
                    <Surname>Pérez</Surname>
                  </PersonName>
                  <Email>juan.perez@ejemplo.com</Email>
                  <Telephone PhoneNumber="1234567890"/>
                </Customer>
              </Profile>
            </ProfileInfo>
          </Profiles>
        </ResGuest>
      </ResGuests>
    </HotelReservation>
  </HotelReservations>
</OTA_HotelResNotifRQ>'

# Respuesta esperada:
# {"message":"Event received and queued successfully","reservationId":"TEST12345"}
```

**Verificar en CloudWatch:**
```bash
# Ver logs del receptor
sam logs -n ReceiverFunction --stack-name opera-salesforce-sync --tail

# Ver logs del procesador
sam logs -n ProcessorFunction --stack-name opera-salesforce-sync --tail
```

**Verificar en Salesforce:**
```sql
SELECT Id, Name, Phone, Email__c, Opera_Reservation_Id__c
FROM Account
WHERE Opera_Reservation_Id__c = 'TEST12345'
```

#### Paso 6: Configurar Alertas por Email (Opcional)
```bash
# Confirmar suscripción SNS (revisar bandeja de entrada de email)
# Hacer clic en el enlace de confirmación en el email de AWS

# Agregar direcciones de email adicionales
./scripts/subscribe-alerts.sh us-east-1 admin-adicional@suempresa.com
```

### Operaciones Continuas

#### Monitoreo

**Panel de CloudWatch:**
```bash
# Acceder vía Consola de AWS:
# CloudWatch → Grupos de logs
#   - /aws/lambda/opera-webhook-receiver
#   - /aws/lambda/opera-salesforce-processor

# O vía CLI
aws logs tail /aws/lambda/opera-webhook-receiver --follow
```

**Métricas Clave para Monitorear:**
- Invocaciones Lambda (deben coincidir con tasa de eventos OPERA)
- Errores Lambda (deben estar cerca de cero)
- Profundidad de cola SQS (debe drenar rápidamente)
- Conteo de mensajes DLQ (debe ser cero)

**Alarmas CloudWatch:**
- **Alarma de Mensajes DLQ**: Se activa cuando aparecen mensajes en Cola de Mensajes Muertos
- **Alarma de Errores del Procesador**: Se activa cuando >5 errores en 5 minutos
- **Alarma de Errores del Receptor**: Se activa cuando >5 errores en 5 minutos

**Notificaciones por Email:** Automáticas vía SNS cuando se activan alarmas

#### Tareas de Mantenimiento

**Diarias:**
- Revisar alarmas de CloudWatch (deben estar en verde)
- Verificar alertas de email

**Semanales:**
- Revisar métricas de ejecución Lambda
- Verificar que la cola SQS está procesando mensajes
- Revisar DLQ para cualquier mensaje fallido

**Mensuales:**
- Revisar CloudWatch Logs Insights para patrones
- Verificar precisión de sincronización con Salesforce
- Actualizar código Lambda si es necesario

**Trimestrales:**
- Revisar costos de AWS
- Actualizar memoria/timeout de Lambda si es necesario
- Rotar credenciales de Salesforce

#### Solución de Problemas

**Problema: Webhooks de OPERA no llegan a Lambda**
```bash
# Revisar configuración OXI de OPERA
# - Verificar que URL coincida con URL de Función Lambda
# - Revisar logs de OPERA para fallos de POST saliente
# - Verificar que firewall permite HTTPS saliente

# Probar endpoint manualmente
curl -X POST https://su-lambda-url/ \
  -H "Content-Type: application/xml" \
  -d '<test>datos</test>'

# Debe devolver 200 OK (incluso si falla el parseo)
```

**Problema: Mensajes en Cola de Mensajes Muertos**
```bash
# Ver mensajes DLQ
aws sqs receive-message \
  --queue-url https://sqs.us-east-1.amazonaws.com/.../opera-events-dlq \
  --max-number-of-messages 10

# Causas comunes:
# - Errores de validación de campos de Salesforce
# - Campos requeridos faltantes en XML
# - Límites de tasa de API de Salesforce

# Revisar logs de Lambda procesador para errores específicos
sam logs -n ProcessorFunction --stack-name opera-salesforce-sync

# Corregir causa raíz, luego reproducir manualmente desde DLQ o dejar que los mensajes expiren
```

**Problema: Fallos de autenticación con Salesforce**
```bash
# Verificar que los secretos son correctos
aws secretsmanager get-secret-value \
  --secret-id opera-sync/salesforce \
  --query SecretString --output text | jq .

# Actualizar secretos si es necesario
./scripts/setup-secrets.sh us-east-1

# Lambda tomará nuevos secretos en la siguiente invocación
# O actualizar variable de entorno Lambda para forzar actualización
```

### Análisis de Costos

**Servicios AWS (Mensuales):**
- Invocaciones Lambda: ~$0.50-1.00 (basado en volumen de eventos)
- URL de Función Lambda: $0 (incluida)
- Solicitudes SQS: ~$0.20-0.50
- CloudWatch Logs: ~$0.10-0.50
- Secrets Manager: ~$0.40 (2 secretos)
- Alarmas CloudWatch: $0.20 (2 alarmas)
- SNS: $0 (bajo volumen)

**Total Estimado: ~$1.40-2.60/mes**

**Costos Adicionales:**
- Licencia OPERA OXI: Varía (verificar con proveedor)
- API Salesforce: $0 (incluida con licencias)

**Tiempo del Personal:**
- Configuración inicial: 2-4 horas
- Mantenimiento mensual: 30 minutos

**Costo Mensual Total: ~$8-10/mes** (AWS + licencia OXI amortizada)

---

## Comparación Detallada

### Latencia y Rendimiento

| Aspecto | Basado en Archivos | OXI Webhook |
|---------|-------------------|-------------|
| **Frecuencia de Sincronización** | Cada 2-4 horas (programación de lotes) | Tiempo real (< 5 segundos) |
| **Nueva Reservación** | Retraso de 2-4 horas | Inmediato |
| **Actualización de Huésped** | Retraso de 2-4 horas | Inmediato |
| **Capacidad de Procesamiento** | Limitada por procesamiento de lotes | Ilimitada (auto-escalado) |
| **Manejo de Picos** | Procesamiento de un solo hilo | Ejecución paralela Lambda |

**Mejor Para:**
- **Basado en Archivos**: Escenarios donde latencia de 2-4 horas es aceptable
- **OXI Webhook**: Requisitos de tiempo real, propiedades de alto volumen

### Infraestructura y Despliegue

| Aspecto | Basado en Archivos | OXI Webhook |
|---------|-------------------|-------------|
| **Requisitos del Servidor** | Windows Server con .NET o Node.js | Ninguno (serverless) |
| **Instalación** | Copia manual de archivos + configuración de servicio | Automatizada vía SAM CLI |
| **Escalabilidad** | Manual (limitada por recursos del servidor) | Automática (administrada por AWS) |
| **Alta Disponibilidad** | Punto único de fallo | Multi-AZ por defecto |
| **Respaldo/Recuperación** | Reinicio manual de servicio | Reintento automático con DLQ |

**Mejor Para:**
- **Basado en Archivos**: Propiedades pequeñas a medianas, infraestructura de servidor existente
- **OXI Webhook**: Cualquier tamaño de propiedad, estrategia cloud-first

### Complejidad Operacional

| Aspecto | Basado en Archivos | OXI Webhook |
|---------|-------------------|-------------|
| **Configuración Inicial** | Moderada (4-6 horas) | Baja (2-4 horas) |
| **Mantenimiento Continuo** | Bajo (1-2 horas/mes) | Muy Bajo (30 min/mes) |
| **Monitoreo** | Archivos de log + alertas email | Paneles CloudWatch + alarmas |
| **Solución de Problemas** | Logs de Windows + logs de aplicación | CloudWatch Logs Insights |
| **Actualizaciones** | Reemplazo manual de archivo + reinicio | Desplegable con CI/CD |

**Mejor Para:**
- **Basado en Archivos**: Equipos cómodos con administración de servidores Windows
- **OXI Webhook**: Equipos con experiencia AWS o estrategia cloud-first

### Consideraciones de Costo

| Tipo de Costo | Basado en Archivos | OXI Webhook |
|--------------|-------------------|-------------|
| **Infraestructura** | $0 (usar servidor existente) | ~$1.40-2.60/mes (AWS) |
| **Licencias** | $0 (OPERA estándar) | Licencia OXI (varía) |
| **Personal** | 1-2 horas/mes | 30 min/mes |
| **Total Mensual** | $0 | ~$8-10/mes |

**Mejor Para:**
- **Basado en Archivos**: Consciente del presupuesto, sin licencia OXI
- **OXI Webhook**: Costo aceptable para sincronización en tiempo real

### Confiabilidad y Manejo de Errores

| Aspecto | Basado en Archivos | OXI Webhook |
|---------|-------------------|-------------|
| **Reintento Automático** | No (reintento manual de archivos fallidos) | Sí (SQS + DLQ con reintentos) |
| **Notificación de Errores** | Alertas email | Alarmas CloudWatch + email |
| **Manejo de Mensajes Fallidos** | Mover a directorio Failed | Cola de Mensajes Muertos |
| **Recuperación** | Reprocesamiento manual de archivo | Reproducción DLQ automática o manual |
| **Monitoreo** | Archivos de log | Métricas + paneles CloudWatch |

**Mejor Para:**
- **Basado en Archivos**: Manejo de errores simple, intervención manual aceptable
- **OXI Webhook**: Recuperación automática, monitoreo de nivel empresarial

### Red y Seguridad

| Aspecto | Basado en Archivos | OXI Webhook |
|---------|-------------------|-------------|
| **Acceso de Red** | HTTPS saliente a Salesforce | HTTPS saliente de OPERA a AWS |
| **Reglas de Firewall** | Endpoints de API Salesforce | URL de Función Lambda |
| **Autenticación** | OAuth 2.0 de Salesforce | OAuth Salesforce + firma OXI opcional |
| **Almacenamiento de Credenciales** | Archivo .env (local) | AWS Secrets Manager (encriptado) |
| **Pista de Auditoría** | Logs de aplicación | CloudWatch Logs (centralizado) |

**Mejor Para:**
- **Basado en Archivos**: Redes restrictivas (solo acceso a Salesforce necesario)
- **OXI Webhook**: HTTPS saliente abierto, mejores prácticas de seguridad

### Escalabilidad

| Aspecto | Basado en Archivos | OXI Webhook |
|---------|-------------------|-------------|
| **Volumen de Eventos** | Limitado por velocidad de procesamiento | Ilimitado (auto-escalado) |
| **Procesamiento Concurrente** | Un archivo a la vez | Invocaciones Lambda paralelas |
| **Manejo de Carga Pico** | Cola en directorio | SQS almacena + auto-escalado |
| **Límites de Recursos** | CPU/Memoria del servidor | Límites de cuenta AWS (muy altos) |

**Mejor Para:**
- **Basado en Archivos**: Volumen predecible, bajo a mediano
- **OXI Webhook**: Volumen variable, cargas pico altas

---

## Matriz de Decisión

### Elegir Enfoque Basado en Archivos Si:

- ✅ **El presupuesto es la preocupación principal** (sin costos de infraestructura adicional)
- ✅ **Licencia OXI no disponible** (exportación estándar OPERA es suficiente)
- ✅ **Latencia de sincronización de 2-4 horas es aceptable** (procesamiento por lotes está bien)
- ✅ **Servidor Windows existente disponible** (puede hospedar el ejecutable)
- ✅ **Manejo de errores simple aceptable** (intervención manual para fallos)
- ✅ **Propiedad pequeña a mediana** (volumen de datos manejable)
- ✅ **Equipo con experiencia en administración de servidores Windows**
- ✅ **Entorno de red restrictivo** (solo acceso a Salesforce permitido)

### Elegir Enfoque OXI Webhook Si:

- ✅ **Sincronización en tiempo real requerida** (actualizaciones inmediatas necesarias)
- ✅ **Licencia OXI disponible** (ya licenciada o presupuesto aprobado)
- ✅ **Alto volumen o carga variable** (necesidad de auto-escalado)
- ✅ **Estrategia cloud-first** (preferir arquitectura serverless)
- ✅ **Monitoreo de nivel empresarial requerido** (integración CloudWatch)
- ✅ **Recuperación automática de errores preferida** (DLQ + reintentos)
- ✅ **Equipo tiene experiencia AWS** (o dispuesto a aprender)
- ✅ **Extensibilidad futura importante** (más fácil agregar características)

### ¿No Puede Decidir? Considere Enfoque Híbrido:

**Comenzar con Basado en Archivos, Migrar a OXI Después:**
- Comenzar con basado en archivos para probar concepto con costo cero
- Monitorear por problemas de latencia o volumen
- Migrar a OXI cuando se apruebe presupuesto o cambien requisitos

**Ambos escenarios usan la misma integración con Salesforce**, haciendo la migración directa.

---

## Migración Entre Enfoques

### De Basado en Archivos → OXI Webhook

**Pasos:**
1. Asegurar que la licencia OXI está activa
2. Desplegar infraestructura AWS (plantilla SAM)
3. Configurar OPERA OXI para enviar POST a URL Lambda
4. Ejecutar ambos enfoques en paralelo por 1 semana (validación)
5. Deshabilitar servicio basado en archivos
6. Monitorear OXI webhook por 1 semana
7. Dar de baja ejecutable basado en archivos

**Consistencia de Datos:** Usar `Opera_Reservation_Id__c` como ID externo para prevenir duplicados durante la transición.

### De OXI Webhook → Basado en Archivos

**Pasos:**
1. Configurar exportaciones de archivos OPERA
2. Desplegar ejecutable basado en archivos
3. Ejecutar ambos enfoques en paralelo por 1 semana
4. Deshabilitar configuración OXI en OPERA
5. Eliminar stack AWS: `sam delete --stack-name opera-salesforce-sync`
6. Monitorear procesamiento basado en archivos por 1 semana

**Nota:** Perdiendo capacidad de sincronización en tiempo real. Asegurar que los interesados aprueben el cambio de latencia.

---

## Apéndice: Documentación de Referencia

### Enfoque Basado en Archivos
- **Repositorio Principal**: `~/workspace/opera-file-sync/`
- **Guía de Configuración**: `opera-file-sync/SETUP_CHECKLIST.md`
- **Mapeo de Campos**: `opera-file-sync/FIELD_MAPPING.md`
- **Servicio de Windows**: `opera-file-sync/WINDOWS_SERVICE.md`
- **Guía de Construcción**: `opera-file-sync/BUILD.md`

### Enfoque OXI Webhook
- **Repositorio Principal**: `~/workspace/opera-to-salesforce-sync/`
- **README Principal**: `opera-to-salesforce-sync/README.md`
- **Soporte OXI**: `opera-to-salesforce-sync/OXI_SUPPORT.md`
- **Configuración OAuth**: `opera-to-salesforce-sync/docs/OAUTH_CREDENTIALS.md`
- **Manual Operacional**: `opera-to-salesforce-sync/OPERATIONAL_RUNBOOK.md`

### Documentación Común
- **Configuración de Campos Salesforce**: Requerido para ambos enfoques
- **Configuración OAuth 2.0**: Requerido para ambos enfoques
- **Requisitos de Red**: Verificar reglas de firewall para enfoque elegido

---

## Soporte y Preguntas

**Para Problemas del Enfoque Basado en Archivos:**
- Revisar logs: `C:\OPERA\Sync\logs\opera-sync.log`
- Revisar: Sección de solución de problemas `opera-file-sync/README.md`
- Probar conectividad: `npm run test`

**Para Problemas del Enfoque OXI Webhook:**
- Revisar CloudWatch Logs vía Consola AWS
- Revisar: `opera-to-salesforce-sync/OPERATIONAL_RUNBOOK.md`
- Probar endpoint: `curl -X POST <webhook-url>`

**Para Ambos Enfoques:**
- Problemas de autenticación Salesforce: Re-ejecutar flujo OAuth
- Problemas de mapeo de campos: Verificar esquema de objeto Salesforce
- Conectividad de red: Revisar reglas de firewall y resolución DNS

---

**Documento mantenido por:** Equipo de Operaciones de TI
**Última actualización:** Febrero 2026
**Próxima revisión:** Mayo 2026
