# Alam Sutera Vegetation & Built-up Change Analysis (2018–2023)

A Google Earth Engine (GEE) and Python project analyzing vegetation dynamics and built-up area expansion around **Alam Sutera, Tangerang / South Tangerang, Indonesia** between 2018 and 2023 using Landsat 8 and Landsat 9 imagery.

Originally completed as an undergraduate *Geographical Information Systems* coursework project at Bina Nusantara University (2025/2026), this repository contains the refactored **v2 pipeline** with proper Collection 2 radiometric scaling, cloud and water masking, raw float32 GeoTIFF exports, and validated correlation analysis.

---

## Study Area & Data
- **ROI (Bounding Box):** `[106.6295, -6.2628, 106.7002, -6.1985]` (Alam Sutera and surrounding areas)
- **Datasets:**
  - 2018: Landsat 8 OLI/TIRS Collection 2 Level-2 (`LANDSAT/LC08/C02/T1_L2`)
  - 2023: Landsat 9 OLI/TIRS Collection 2 Level-2 (`LANDSAT/LC09/C02/T1_L2`)
- **Composite:** Annual median composite (`Jan 1 – Dec 31`)
- **Resolution & CRS:** 30 m (`240 × 264` pixels), `EPSG:4326`
- **Tools:** Google Earth Engine (JavaScript API), Python in Google Colab (`rasterio`, `geopandas`, `contextily`, `matplotlib`, `numpy`, `scipy`)

---

## Background & Methodology

### Workflow (Cartographic Model)
```text
[Landsat 8 (2018) & Landsat 9 (2023) C2 L2] + [Alam Sutera ROI]
                          │
                          ▼
         Cloud & Water Masking (QA_PIXEL)
         + Reflectance Scaling (DN × 0.0000275 − 0.2)
                          │
                          ▼
          Annual Median Composite & Clip to ROI
                          │
            ┌─────────────┴─────────────┐
            ▼                           ▼
     NDVI Calculation            NDBI Calculation
      (SR_B5, SR_B4)              (SR_B6, SR_B5)
            │                           │
            └─────────────┬─────────────┘
                          ▼
        Change Detection (2023 − 2018) & Thresholding
        • Loss: ΔNDVI < −0.2    • Gain: ΔNDVI > 0.2
        • Built-up: NDBI > 0.0
                          │
            ┌─────────────┴─────────────┐
            ▼                           ▼
   Area Stats (ha) &            Raw Float32 GeoTIFF
   Pearson Correlation          Export to Drive (6 bands)
                                        │
                                        ▼
                            Python / Colab Visualization
                            (Maps, Scatter Plots, Basemap Overlay)
```

### Spectral Indices
- **NDVI (Normalized Difference Vegetation Index)** measures vegetation density and health using Near-Infrared (NIR, strongly reflected by healthy leaves) and Red light (absorbed by chlorophyll):
  $$\text{NDVI} = \frac{\text{NIR} - \text{Red}}{\text{NIR} + \text{Red}} = \frac{\text{SR\_B5} - \text{SR\_B4}}{\text{SR\_B5} + \text{SR\_B4}}$$
  Values range from `-1` to `1`: `> 0.5` indicates dense vegetation, `0.2–0.5` moderate vegetation, `0–0.2` sparse vegetation or built-up surfaces, and `< 0` water or non-vegetated surfaces.

- **NDBI (Normalized Difference Built-up Index)** highlights built-up areas such as buildings, roads, and commercial zones by comparing Short-Wave Infrared (SWIR, high on built structures) against NIR:
  $$\text{NDBI} = \frac{\text{SWIR} - \text{NIR}}{\text{SWIR} + \text{NIR}} = \frac{\text{SR\_B6} - \text{SR\_B5}}{\text{SR\_B6} + \text{SR\_B5}}$$
  Positive values generally represent built-up surfaces, while negative values indicate vegetation or water.

- **Change Detection:** Combines *image differencing* (`NDVI_2023 − NDVI_2018` and `NDBI_2023 − NDBI_2018`) with *thresholding* (`ΔNDVI < −0.2` for vegetation loss, `ΔNDVI > 0.2` for gain). Water bodies are masked via `QA_PIXEL` bit 7 to avoid false-positive built-up detections along rivers and ponds.

---

## Results Summary (2018–2023)

| Metric | Value |
| :--- | :--- |
| Vegetation Loss (`ΔNDVI < -0.2`) | 178.32 ha |
| Vegetation Gain (`ΔNDVI > 0.2`) | 39.98 ha |
| Built-up Area 2018 (`NDBI > 0`) | 1,761.56 ha |
| Built-up Area 2023 (`NDBI > 0`) | 2,042.48 ha |
| New Built-up Expansion (2018–2023) | 434.65 ha |
| Net Built-up Change | +280.92 ha |
| Pearson $r$ (NDVI vs. NDBI, 2018) | -0.822 ($p < 0.001$) |
| Pearson $r$ (NDVI vs. NDBI, 2023) | -0.804 ($p < 0.001$) |

---

## Spatial Verification: Why the Detection Holds Up

Cross-checking the vectorized vegetation change polygons (`outputs/maps.png`) against real-world developments between 2018 and 2023 confirms that the detected clusters line up with actual land-cover shifts rather than random noise:

### Vegetation Loss (`ΔNDVI < -0.2`)
- **Linear diagonal corridor in the north (Kunciran interchange):** Matches the land clearing and construction footprint of the **JORR II Toll Road** around Gerbang Tol Kunciran 1 — specifically the *Kunciran–Serpong* section (inaugurated Dec 2019) and the *Cengkareng–Batuceper–Kunciran* section (inaugurated Apr 2021).
- **Large central cluster (south of Jakarta–Merak Toll Road):** Aligns directly with high-density commercial and residential developments around IKEA Alam Sutera, including **Sky House Alam Sutera+**, **EleVee Residences** (groundbreaking in 2021), and the **Jakarta Premium Outlets** site development.
- **Scattered pockets in the northeast & southeast:** Correspond to localized residential/commercial land clearing outside the core Alam Sutera township (Pinang / Kunciran / North Serpong).

### Vegetation Gain (`ΔNDVI > 0.2`)
- **Corridors and smaller clusters inside/around the township:** Align with roadside greenery, residential cluster parks, and municipal greening programs across Tangerang City (expansion of RTH/public green spaces between 2021 and 2023).
- *Note:* Not every green pixel necessarily represents a new formal park — some smaller patches reflect natural vegetation regrowth on idle lots or slight seasonal moisture differences between the 2018 and 2023 composites.

### Statistical Consistency
- **Infill development:** Because Alam Sutera was already largely developed by 2018 (`1,761.56 ha` built-up), the 2018 vs. 2023 maps show localized infill changes rather than broad urban sprawl.
- **Inverse correlation:** The negative linear correlation between NDVI and NDBI remains strong in both years (`r = -0.822` in 2018 and `r = -0.804` in 2023), confirming physically consistent spectral behavior after applying C2 L2 scale factors and raw float exports.

---

## Visual Outputs

### 1. NDVI & NDBI Comparison (2018 vs. 2023)
![NDVI and NDBI Comparison](outputs/ndvi_ndbi_comparison.png)

### 2. Change Detection Maps (ΔNDVI & ΔNDBI)
![Change Detection Maps](outputs/change_detection.png)

### 3. NDVI vs. NDBI Correlation (Raw Float Values)
![NDVI vs NDBI Correlation](outputs/correlation.png)

### 4. Vectorized Vegetation Gain & Loss Overlay (Esri Satellite Basemap)
![Vegetation Change Basemap Overlay](outputs/maps.png)
