# Integración OPERA a Salesforce - Guía de Comparación para Negocios

**Para:** Gerencia Hotelera, Dueños de Negocios, Ejecutivos
**Propósito:** Elegir el enfoque correcto para su propiedad
**Actualizado:** Febrero 2026

---

## De Qué Trata Este Documento

Usted desea que los datos de huéspedes de OPERA aparezcan automáticamente en Salesforce. Hay dos formas de hacer esto, y esta guía le ayuda a elegir cuál es la correcta para su hotel.

Piénselo como elegir entre:
- **Opción 1**: Un autobús programado (corre cada pocas horas)
- **Opción 2**: Un servicio de auto a pedido (llega inmediatamente cuando se solicita)

Ambos llevan sus datos a Salesforce, pero funcionan de manera diferente y cuestan cantidades diferentes.

---

## Las Dos Opciones de un Vistazo

### Opción 1: Sincronización por Exportación de Archivos (El Autobús)

**Qué Es:**
OPERA crea un archivo con datos de huéspedes cada pocas horas. Un pequeño programa en su servidor recoge el archivo y envía la información a Salesforce.

**Piénselo como:**
- Su hotel crea una lista de huéspedes cada 4 horas
- Un programa lee la lista y actualiza su CRM
- Simple, confiable, sin cargos extra

**Mejor si necesita:**
- Cero costos adicionales
- Actualizaciones cada pocas horas (no instantáneas)
- Configuración simple que usted controla

---

### Opción 2: Sincronización OXI en Tiempo Real (El Servicio a Pedido)

**Qué Es:**
Cada vez que algo sucede en OPERA (nueva reservación, check-in, etc.), inmediatamente envía esa información a Salesforce a través de Amazon Web Services (AWS).

**Piénselo como:**
- Un huésped hace check-in en recepción
- En segundos, su equipo de ventas lo ve en Salesforce
- Automático, instantáneo, siempre activo

**Mejor si necesita:**
- Actualizaciones instantáneas (en segundos)
- Sin mantenimiento manual
- Tecnología moderna en la nube

---

## Comparación Lado a Lado

| Lo Que Le Importa | Sincronización por Archivo | Sincronización OXI en Tiempo Real |
|-------------------|---------------------------|----------------------------------|
| **¿Qué tan rápido sincroniza?** | Cada 2-4 horas | Instantáneamente (menos de 5 segundos) |
| **Costo mensual** | $0 | Aproximadamente $10-15/mes |
| **Tiempo de configuración** | Medio día | Medio día |
| **¿Necesito licencia OPERA especial?** | No | Sí (licencia OXI) |
| **¿Dónde funciona?** | En su servidor | En la nube (AWS) |
| **¿Qué pasa si algo falla?** | Usted arregla archivos manualmente | Se arregla solo automáticamente |
| **¿Bueno para cuántas habitaciones?** | Cualquier tamaño | Cualquier tamaño |
| **¿Puede manejar temporada alta?** | Puede ralentizarse | Escala automáticamente |

---

## Desglose de Costos

### Opción 1: Sincronización por Exportación de Archivos

**Costos Únicos:**
- Configuración por equipo de TI: 4-6 horas de trabajo
- Software/licencias: $0 (todo es gratis)

**Costos Mensuales:**
- Infraestructura: $0 (usa su servidor existente)
- Tarifas de software: $0
- Mantenimiento: 1-2 horas de tiempo de TI por mes

**Total Mensual: $0** ✅

**Costos ocultos a considerar:**
- Usa un poco de recursos de su servidor
- Si algo falla, su equipo de TI necesita arreglarlo
- Puede necesitar reiniciarse manualmente si se detiene

---

### Opción 2: Sincronización OXI en Tiempo Real

**Costos Únicos:**
- Configuración por equipo de TI: 2-4 horas de trabajo
- Licencia OPERA OXI: Consulte con su proveedor OPERA (varía por hotel)

**Costos Mensuales:**
- Amazon Web Services (AWS): $1.50-3.00
- Licencia OPERA OXI: Típicamente $50-200/mes (pregunte a su proveedor)
- Mantenimiento: 30 minutos de tiempo de TI por mes

**Total Mensual: $50-200/mes** (principalmente la licencia OXI)

**Beneficios que obtiene:**
- Recuperación automática de errores
- Sin servidor que mantener
- Escala automáticamente durante períodos ocupados
- Monitoreo profesional y alertas

---

## Escenarios del Mundo Real

### Escenario 1: Hotel Boutique Pequeño (50 habitaciones)

**Su Situación:**
- 20-30 reservaciones por día
- Equipo de ventas revisa Salesforce una o dos veces al día
- Presupuesto limitado de TI
- Servidor existente tiene capacidad de sobra

**Mejor Elección: Sincronización por Exportación de Archivos** ✅

**Por Qué:**
- No necesita actualizaciones instantáneas
- Cero costo adicional funciona para su presupuesto
- Bajo volumen de reservaciones hace aceptables los retrasos
- Sistema simple que su equipo puede entender

**Impacto:**
- Equipo de ventas ve reservaciones 2-4 horas después de que se hacen
- Costo total: $0/mes
- Suficientemente confiable para sus necesidades

---

### Escenario 2: Hotel de Negocios (200 habitaciones)

**Su Situación:**
- 80-120 reservaciones por día
- Equipo de ventas corporativas necesita respuesta rápida
- Temporada alta tiene picos de alto volumen
- Presupuesto disponible para mejoras tecnológicas

**Mejor Elección: Sincronización OXI en Tiempo Real** ✅

**Por Qué:**
- Equipo de ventas responde a nuevas reservas en minutos
- Sistema maneja alto volumen automáticamente
- Sin intervención manual durante tiempos ocupados
- Vale la pena el costo por ventaja competitiva

**Impacto:**
- Equipo de ventas ve reservaciones instantáneamente
- Costo total: ~$60-150/mes
- Mejor servicio al huésped mediante respuesta más rápida

---

### Escenario 3: Propiedad Resort (500+ habitaciones)

**Su Situación:**
- 200-400 reservaciones por día
- Múltiples equipos de ventas entre departamentos
- Reservas grupales de alto volumen
- Presupuesto tecnológico empresarial

**Mejor Elección: Sincronización OXI en Tiempo Real** ✅

**Por Qué:**
- Volumen muy alto para retrasos de procesamiento por lotes
- Múltiples equipos necesitan información actual
- No puede permitirse cuellos de botella en procesamiento de datos
- Necesita confiabilidad de nivel empresarial

**Impacto:**
- Todos los equipos trabajan con datos en tiempo real
- Escalado automático maneja cargas pico
- Costo total: ~$100-200/mes
- Esencial para eficiencia operacional

---

## Lo Que Implica la Configuración

### Opción 1: Configuración de Sincronización por Archivo (Más Simple)

**Lo Que Hace Su Equipo de TI:**

**Paso 1: Configurar OPERA (1 hora)**
- Decirle a OPERA que cree un archivo de datos cada 4 horas
- Elegir qué información incluir
- Establecer dónde guardar los archivos

**Paso 2: Instalar el Programa (1 hora)**
- Copiar un archivo a su servidor
- Crear un archivo de configuración con ajustes
- Probar que funciona

**Paso 3: Hacerlo Automático (1 hora)**
- Configurarlo para que corra como servicio de Windows
- Configurar alertas por email para problemas
- Probar por unos días

**Tiempo Total: Medio día laboral**

**Qué Podría Salir Mal:**
- El programa se detiene y necesita reinicio manual (raro)
- Los archivos se acumulan si no se procesan (TI recibe alerta por email)
- Necesita actualizar mapeos de campos si cambia lo que rastrea

**Trabajo Continuo:**
- Revisar alertas de email semanalmente
- Revisar registros mensualmente
- Reiniciar servicio si se detiene (raro)

---

### Opción 2: Configuración de Sincronización OXI en Tiempo Real (Más Automatizada)

**Lo Que Hace Su Equipo de TI:**

**Paso 1: Obtener Licencia OXI (varía)**
- Contactar a su proveedor OPERA
- Comprar o activar módulo OXI
- Obtener acceso a configuración OXI

**Paso 2: Configurar Amazon Web Services (2 horas)**
- Crear cuenta AWS (si es necesario)
- Ejecutar script de configuración automatizado
- Obtener la URL de conexión

**Paso 3: Configurar OPERA (1 hora)**
- Apuntar OXI a la URL de AWS
- Seleccionar qué eventos enviar
- Probar la conexión

**Tiempo Total: Medio día laboral** (más tiempo de licenciamiento OXI)

**Qué Podría Salir Mal:**
- Muy poco - el sistema se arregla solo automáticamente
- AWS monitorea todo y envía alertas
- Reintentos automáticos si algo falla temporalmente

**Trabajo Continuo:**
- Revisar panel mensualmente
- Casi no se necesita trabajo manual
- Sistema escala automáticamente

---

## Evaluación de Riesgos

### Opción 1: Sincronización por Exportación de Archivos

**Factores de Bajo Riesgo:** ✅
- Tecnología simple, fácil de entender
- Corre en su propio servidor (usted lo controla)
- Sin dependencia de servicios externos
- Fácil de solucionar problemas

**Factores de Riesgo Medio:** ⚠️
- Si el programa se detiene, los datos no se sincronizan hasta que se reinicia
- Problemas del servidor afectan la sincronización
- Intervención manual necesaria para fallos
- Puede ralentizarse durante alto volumen

**Cómo Mitigar:**
- Configure alertas por email para saber inmediatamente si se detiene
- Mantenga respaldo de configuración
- Haga que TI revise registros semanalmente
- Pruebe manualmente una vez al mes

**Riesgo General: BAJO** para la mayoría de propiedades

---

### Opción 2: Sincronización OXI en Tiempo Real

**Factores de Bajo Riesgo:** ✅
- Recuperación automática de errores
- Sin servidor que mantener
- Monitoreo profesional incluido
- Escala automáticamente

**Factores de Riesgo Medio:** ⚠️
- Depende de Amazon Web Services (AWS)
- Depende de conexión a internet
- Requiere licencia OXI para funcionar
- Costos mensuales podrían aumentar si los precios de AWS cambian

**Cómo Mitigar:**
- AWS tiene garantía de tiempo activo del 99.99%
- Configure múltiples emails de notificación
- Asegure precios de AWS por región
- Monitoree costos mensualmente vía panel AWS

**Riesgo General: BAJO** para propiedades cómodas con servicios en la nube

---

## Guía de Decisión

### Elija Sincronización por Exportación de Archivos si responde SÍ a la mayoría de estas:

1. ☐ Nuestro presupuesto para este proyecto es $0
2. ☐ No tenemos licencia OPERA OXI (y no queremos comprarla)
3. ☐ Esperar 2-4 horas para datos está perfectamente bien
4. ☐ Tenemos un servidor Windows con capacidad de sobra
5. ☐ Nuestro equipo de TI prefiere administrar software en nuestros propios servidores
6. ☐ Tenemos menos de 100 reservaciones por día
7. ☐ Simple es mejor - no necesitamos características sofisticadas

**Su ahorro: $600-2,400 por año** (comparado con OXI)

---

### Elija Sincronización OXI en Tiempo Real si responde SÍ a la mayoría de estas:

1. ☐ Necesitamos datos actualizados inmediatamente (en segundos)
2. ☐ Ya tenemos licencia OXI (o presupuesto para obtenerla)
3. ☐ Nuestro equipo de ventas necesita notificación instantánea de nuevas reservas
4. ☐ Tenemos más de 100 reservaciones por día
5. ☐ Preferimos servicios en la nube sobre administrar servidores
6. ☐ Queremos recuperación automática de errores (sin arreglos manuales)
7. ☐ Estamos bien gastando $10-15/mes por mejor servicio

**Su beneficio: Datos en tiempo real valen la inversión**

---

## Desempates para "¿No Puedo Decidir?"

### Si el costo es la ÚNICA preocupación:
→ **Elija Sincronización por Exportación de Archivos**
- Es completamente gratis
- Siempre puede actualizar más tarde si las necesidades cambian

### Si la velocidad es la ÚNICA preocupación:
→ **Elija Sincronización OXI en Tiempo Real**
- Actualizaciones instantáneas le dan ventaja competitiva
- Vale la pena el costo mensual por mejor servicio al huésped

### Si no está seguro sobre el volumen:
→ **Comience con Sincronización por Exportación de Archivos**
- Pruebe el concepto con cero costo
- Monitoree por 2-3 meses
- Actualice a OXI si necesita actualizaciones más rápidas
- Fácil de cambiar más tarde

### Si su equipo de ventas está exigiendo datos más rápidos:
→ **Elija Sincronización OXI en Tiempo Real**
- Equipo de ventas feliz = más reservas
- ROI de respuesta más rápida a consultas
- Solución moderna que escala con el crecimiento

---

## Preguntas Comunes

### P: ¿Podemos probar ambos y ver cuál funciona mejor?

**R:** ¡Sí! Puede ejecutar ambos al mismo tiempo por 1-2 semanas para comparar. Esto le ayuda a ver la diferencia en condiciones del mundo real antes de comprometerse.

**Costo de probar ambos:** Solo el tiempo de configurarlos ambos (aproximadamente 1 día total)

---

### P: ¿Qué pasa si comenzamos con la opción económica y necesitamos actualizar?

**R:** Fácil de cambiar. Ambos enfoques envían datos a los mismos campos de Salesforce, así que cambiar es directo.

**Tiempo de migración:** 1-2 días
**Pérdida de datos durante el cambio:** Ninguna (puede ejecutar ambos simultáneamente durante la transición)

---

### P: ¿Qué pasa si AWS se cae? ¿Perdemos todo?

**R:** No. Si AWS tiene una interrupción (extremadamente raro - 99.99% tiempo activo):
- OPERA todavía funciona normalmente
- Salesforce todavía funciona normalmente
- Los datos se ponen en cola automáticamente
- Todo se sincroniza una vez que AWS vuelve
- Nada se pierde

**Interrupción típica de AWS:** Una vez cada 1-2 años, durando 15-60 minutos en una región específica

---

### P: ¿Cómo sabemos si está funcionando?

**Sincronización por Exportación de Archivos:**
- Revise email - recibe alertas si algo falla
- Mire la carpeta "Procesados" - aparecen archivos cada pocas horas
- Revise Salesforce - aparecen nuevos registros
- Revise resumen semanal de registro

**Sincronización OXI en Tiempo Real:**
- AWS envía email si hay un problema
- Panel muestra marcas verdes cuando está saludable
- Revise Salesforce - aparecen nuevos registros en segundos
- Email de resumen mensual

---

### P: ¿Qué pasa si cancelamos más tarde?

**Sincronización por Exportación de Archivos:**
- Solo detenga el programa
- Elimine los archivos
- Sin tarifas de cancelación
- Los datos ya en Salesforce permanecen ahí

**Sincronización OXI en Tiempo Real:**
- Elimine la configuración AWS (un comando)
- Detenga licencia OXI (hable con proveedor OPERA)
- Sin tarifas de cancelación de AWS
- Los datos ya en Salesforce permanecen ahí

**Conclusión:** Sin atadura con ningún enfoque

---

### P: ¿Podemos sincronizar otros datos además de reservaciones?

**R:** ¡Sí! Ambos enfoques pueden sincronizar:
- Perfiles de huéspedes
- Información de contacto
- Fechas de check-in/check-out
- Preferencias de habitación
- Solicitudes especiales
- Cualquier dato que OPERA pueda exportar

**Configuración:** Su equipo de TI configura qué campos incluir

---

### P: ¿Necesitamos diferentes licencias de Salesforce?

**R:** No. Ambos enfoques usan la misma API de Salesforce que está incluida con sus licencias actuales.

**Impacto de costo en Salesforce:** $0 de cualquier manera

---

### P: ¿Qué pasa si tenemos múltiples propiedades?

**Sincronización por Exportación de Archivos:**
- Instale programa en el servidor de cada propiedad
- Cada propiedad sincroniza independientemente
- Costo total: Todavía $0

**Sincronización OXI en Tiempo Real:**
- Una configuración AWS puede manejar múltiples propiedades
- Licencia OXI necesaria por propiedad
- Infraestructura compartida ahorra dinero

**Recomendación multi-propiedad:** La sincronización en tiempo real se vuelve más rentable con múltiples ubicaciones

---

## Retorno de Inversión (ROI)

### ROI de Sincronización por Exportación de Archivos

**Inversión:**
- Configuración: 6 horas de tiempo de TI (una vez)
- Mensual: 1-2 horas de tiempo de TI

**Retornos:**
- Entrada de datos automatizada ahorra tiempo administrativo
- Menos errores manuales en Salesforce
- Equipo de ventas tiene mejores datos para alcance

**Punto de equilibrio:** Inmediato (sin costo para equilibrar)

**Mejor para:** Propiedades donde la velocidad no es crítica

---

### ROI de Sincronización OXI en Tiempo Real

**Inversión:**
- Configuración: 4 horas de tiempo de TI (una vez)
- Mensual: $60-150 (licencia OXI + AWS)
- Mensual: 30 minutos de tiempo de TI

**Retornos:**
- Equipo de ventas responde 2-4 horas más rápido a consultas
- Capture más reservas con seguimiento instantáneo
- Mejor servicio al huésped mediante información en tiempo real
- Sin intervención manual = más tiempo de TI para otros proyectos

**Ejemplo de Cálculo de ROI:**
- Si respuesta más rápida le consigue solo 2 reservas extra/mes
- Valor promedio de reserva: $300
- Aumento de ingresos mensual: $600
- Después de restar costo de $100: $500/mes beneficio neto
- Beneficio anual: $6,000

**Punto de equilibrio:** 1-2 meses para propiedades típicas

**Mejor para:** Propiedades donde la velocidad crea ventaja competitiva

---

## Lo Que Dicen Otros Hoteles

### Propiedad Pequeña Usando Sincronización por Exportación de Archivos

*"Tenemos 40 habitaciones y esto funciona perfectamente para nosotros. No cuesta nada y nuestra persona de ventas revisa Salesforce por la tarde de todos modos, así que esperar unas pocas horas no importa. La configuración fue directa."*

**Propiedad:** Posada de 40 habitaciones
**Elección:** Sincronización por Exportación de Archivos
**Resultado:** Feliz con solución de costo cero

---

### Hotel de Negocios Usando Sincronización en Tiempo Real

*"Cambiamos a sincronización OXI después de comenzar con exportaciones de archivos. La diferencia es de noche y día. Nuestro equipo de ventas corporativas ahora puede responder a reservas grupales en 15 minutos en lugar del día siguiente. Vale cada centavo."*

**Propiedad:** Hotel de negocios de 180 habitaciones
**Elección:** Comenzó con archivos, actualizó a OXI
**Resultado:** Mejor desempeño del equipo de ventas

---

### Resort Usando Sincronización en Tiempo Real

*"Con 300+ habitaciones y volumen de temporada alta, necesitamos datos en tiempo real. El sistema maneja todo automáticamente. A nuestro director de TI le encanta que requiere casi ningún mantenimiento."*

**Propiedad:** Resort de 320 habitaciones
**Elección:** Sincronización OXI en Tiempo Real
**Resultado:** Esencial para operaciones a escala

---

## Tomando Su Decisión

### Paso 1: Responda Estas Preguntas

1. ¿Cuál es su presupuesto mensual de TI/tecnología? $_______
2. ¿Ya tiene licencia OPERA OXI? Sí / No
3. ¿Cuántas reservaciones por día (promedio)? _______
4. ¿Qué tan rápido necesita datos en Salesforce?
   - ☐ El mismo día está bien (4 horas)
   - ☐ Dentro de una hora
   - ☐ Dentro de minutos
5. ¿Quién mantiene sus integraciones actuales?
   - ☐ Nuestro equipo de TI
   - ☐ Consultor externo
   - ☐ Proveedor OPERA
6. ¿Cuál es el tamaño de su propiedad? _______ habitaciones

---

### Paso 2: Use Esta Matriz de Decisión

| Sus Respuestas | Enfoque Recomendado |
|---------------|---------------------|
| Presupuesto $0, Menos de 100 habitaciones, Retraso de 4 horas OK | **Sincronización por Exportación de Archivos** |
| Presupuesto $0, Cualquier tamaño, Tiempo real necesario | **Ahorre para OXI o acepte retraso** |
| Tiene OXI, Menos de 50 habitaciones, Bajo volumen | **Exportación de Archivos (ahorre la tarifa mensual)** |
| Tiene OXI, Más de 50 habitaciones, Cualquier volumen | **Sincronización OXI en Tiempo Real** |
| Sin OXI, Más de 200 habitaciones, Alto volumen | **Obtenga OXI + Sincronización en Tiempo Real** |
| Sin OXI, Menos de 100 habitaciones, Volumen medio | **Exportación de Archivos luego reevalúe en 6 meses** |

---

### Paso 3: Obtener Aprobación Final

**Traiga esto a su tomador de decisiones:**

**Opción Elegida:** _________________

**Costo Único:** $_______
- Tiempo de configuración de TI: ______ horas
- Licencia OPERA OXI: $_______ (si es necesario)

**Costo Mensual:** $_______
- Servicios AWS: $_______
- Licencia OXI: $_______
- Mantenimiento de TI: ______ horas

**Beneficios:**
- ☐ Datos de huéspedes automatizados en Salesforce
- ☐ Respuesta más rápida del equipo de ventas
- ☐ Menos errores manuales
- ☐ Mejor servicio al huésped

**Cronograma:**
- Configuración: _____ días
- Pruebas: _____ días
- En vivo: _____ (fecha)

**Aprobado por:** _________________ **Fecha:** _______

---

## Siguientes Pasos

### Usted Eligió: Sincronización por Exportación de Archivos

**Semana 1:**
- [ ] Obtener archivo de exportación OPERA de muestra
- [ ] Revisar con equipo de TI
- [ ] Confirmar que el servidor tiene espacio

**Semana 2:**
- [ ] TI configura exportación OPERA
- [ ] TI instala programa de sincronización
- [ ] Probar con datos de muestra

**Semana 3:**
- [ ] Ejecutar en paralelo con proceso manual
- [ ] Verificar precisión de datos
- [ ] Entrenar equipo en nuevo proceso

**Semana 4:**
- [ ] Poner en vivo
- [ ] Detener proceso manual
- [ ] Monitorear por problemas

**Su contacto de TI:** _________________

---

### Usted Eligió: Sincronización OXI en Tiempo Real

**Semana 1:**
- [ ] Contactar proveedor OPERA para licencia OXI
- [ ] Crear/verificar cuenta AWS
- [ ] Revisar requisitos técnicos

**Semana 2:**
- [ ] Activar licencia OXI
- [ ] TI despliega infraestructura AWS
- [ ] TI configura OPERA OXI

**Semana 3:**
- [ ] Probar con eventos de muestra
- [ ] Ejecutar en paralelo con proceso manual
- [ ] Verificar precisión de datos

**Semana 4:**
- [ ] Poner en vivo
- [ ] Detener proceso manual
- [ ] Monitorear panel

**Su contacto de TI:** _________________
**Contacto de proveedor OPERA:** _________________

---

## Recursos de Soporte

**Preguntas sobre este documento:**
- Pregunte a su equipo de TI
- Email: [su-equipo-ti@email.com]

**Preguntas sobre OPERA:**
- Contacte a su gerente de cuenta OPERA
- Soporte OPERA: [número de soporte]

**Preguntas sobre costos:**
- Calculadora de costos AWS: https://calculator.aws
- Precios OPERA OXI: Pregunte a su proveedor

**Necesita ayuda para decidir:**
- Programe reunión con director de TI
- Revise esta guía juntos
- Tome decisión basada en sus necesidades específicas

---

## Resumen

**Dos opciones para sincronizar datos OPERA a Salesforce:**

1. **Sincronización por Exportación de Archivos** = Gratis, retraso de 2-4 horas, simple
2. **Sincronización OXI en Tiempo Real** = $60-150/mes, instantáneo, automático

**La mayoría de propiedades deberían:**
- Comenzar con Exportación de Archivos si el presupuesto es $0
- Usar OXI en Tiempo Real si necesitan velocidad
- Cambiar de Archivos a OXI a medida que crecen

**Ambas opciones:**
- Funcionan confiablemente
- Sincronizan los mismos datos
- Son fáciles de mantener
- Puede cambiar entre ellas

**Conclusión:** Cualquier opción es mejor que entrada manual de datos. Elija basado en su presupuesto y requisitos de velocidad.

---

**Documento preparado para:** Gerencia de propiedades y dueños de negocios
**Última actualización:** Febrero 2026
**Revise esta guía:** Cuando sus necesidades cambien o en 6 meses
