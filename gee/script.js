// region of interest
var roi = ee.Geometry.Rectangle([106.6295, -6.2628, 106.7002, -6.1985]);
Map.centerObject(roi, 14);
Map.addLayer(roi, {color: 'yellow'}, 'ROI', false);

// cloud masking & collection scale factor
function maskAndScaleL89(image) {
  var qa = image.select('QA_PIXEL');
  var dilatedCloud = 1 << 1;
  var cirrus = 1 << 2;
  var cloud = 1 << 3;
  var cloudShadow = 1 << 4;
  var water = 1 << 7;

  var mask = qa.bitwiseAnd(dilatedCloud).eq(0)
    .and(qa.bitwiseAnd(cirrus).eq(0))
    .and(qa.bitwiseAnd(cloud).eq(0))
    .and(qa.bitwiseAnd(cloudShadow).eq(0))
    .and(qa.bitwiseAnd(water).eq(0));

  var opticalBands = image.select('SR_B.').multiply(0.0000275).add(-0.2);

  return image.addBands(opticalBands, null, true)
              .updateMask(mask);
}

// build median
function getComposite(collectionId, year) {
  return ee.ImageCollection(collectionId)
    .filterBounds(roi)
    .filterDate(year + '-01-01', year + '-12-31')
    .map(maskAndScaleL89)
    .median()
    .clip(roi);
}

var img2018 = getComposite('LANDSAT/LC08/C02/T1_L2', 2018);
var img2023 = getComposite('LANDSAT/LC09/C02/T1_L2', 2023);

// spectral indices
function addIndices(img) {
  var ndvi = img.normalizedDifference(['SR_B5', 'SR_B4']).rename('NDVI');
  var ndbi = img.normalizedDifference(['SR_B6', 'SR_B5']).rename('NDBI');
  return img.addBands([ndvi, ndbi]);
}

var s2018 = addIndices(img2018);
var s2023 = addIndices(img2023);

var ndvi2018 = s2018.select('NDVI');
var ndvi2023 = s2023.select('NDVI');
var ndbi2018 = s2018.select('NDBI');
var ndbi2023 = s2023.select('NDBI');

var ndviChange = ndvi2023.subtract(ndvi2018).rename('NDVI_Change');
var ndbiChange = ndbi2023.subtract(ndbi2018).rename('NDBI_Change');

var ndviVis = {min: -0.2, max: 0.8, palette: ['#a50026', '#f46d43', '#fee08b', '#66bd63', '#006837']};
var ndbiVis = {min: -0.4, max: 0.4, palette: ['#2166ac', '#f7f7f7', '#b2182b']};
var changeVis = {min: -0.4, max: 0.4, palette: ['#d73027', '#fc8d59', '#ffffbf', '#91cf60', '#1a9850']};

Map.addLayer(ndvi2018, ndviVis, 'NDVI 2018');
Map.addLayer(ndvi2023, ndviVis, 'NDVI 2023');
Map.addLayer(ndviChange, changeVis, 'NDVI Change');
Map.addLayer(ndbi2018, ndbiVis, 'NDBI 2018', false);
Map.addLayer(ndbi2023, ndbiVis, 'NDBI 2023', false);

var pixelArea = ee.Image.pixelArea();

function calcAreaHa(mask, label) {
  var stats = pixelArea.updateMask(mask).reduceRegion({
    reducer: ee.Reducer.sum(),
    geometry: roi,
    scale: 30,
    maxPixels: 1e13
  });
  var ha = ee.Number(stats.get('area')).divide(10000);
  print(label + ' (ha):', ha);
}

var ndviLoss = ndviChange.lt(-0.2);
var ndviGain = ndviChange.gt(0.2);
var built2018 = ndbi2018.gt(0.0);
var built2023 = ndbi2023.gt(0.0);
var builtExpansion = built2023.and(built2018.not());

calcAreaHa(ndviLoss, 'Vegetation Loss');
calcAreaHa(ndviGain, 'Vegetation Gain');
calcAreaHa(built2018, 'Built-up 2018');
calcAreaHa(built2023, 'Built-up 2023');
calcAreaHa(builtExpansion, 'New Built-up Expansion');

// pearson
function printCorrelation(ndvi, ndbi, year) {
  var stack = ndvi.rename('NDVI').addBands(ndbi.rename('NDBI'));
  var corr = stack.reduceRegion({
    reducer: ee.Reducer.pearsonsCorrelation(),
    geometry: roi,
    scale: 30,
    maxPixels: 1e13
  });
  print('Pearson (NDVI vs NDBI) ' + year + ':', corr.get('correlation'));
}

printCorrelation(ndvi2018, ndbi2018, '2018');
printCorrelation(ndvi2023, ndbi2023, '2023');

var exportStack = ee.Image.cat([
  ndvi2018.rename('ndvi_2018'),
  ndvi2023.rename('ndvi_2023'),
  ndviChange.rename('ndvi_change'),
  ndbi2018.rename('ndbi_2018'),
  ndbi2023.rename('ndbi_2023'),
  ndbiChange.rename('ndbi_change')
]).toFloat();

Export.image.toDrive({
  image: exportStack,
  description: 'alam_sutera_ndvi_ndbi_2018_2023_raw',
  folder: 'GEE_Exports',
  fileNamePrefix: 'alam_sutera_indices_2018_2023',
  region: roi,
  scale: 30,
  crs: 'EPSG:4326',
  maxPixels: 1e13
});


// annual time series 2018–2023 
var years = ee.List.sequence(2018, 2023);

var mergedL89 = ee.ImageCollection('LANDSAT/LC08/C02/T1_L2')
  .merge(ee.ImageCollection('LANDSAT/LC09/C02/T1_L2'))
  .filterBounds(roi)
  .filterDate('2018-01-01', '2024-01-01')
  .map(maskAndScaleL89);

var annualCollection = ee.ImageCollection.fromImages(
  years.map(function(y) {
    y = ee.Number(y);
    var start = ee.Date.fromYMD(y, 1, 1);
    var end = start.advance(1, 'year');

    var img = mergedL89
      .filterDate(start, end)
      .median()
      .clip(roi);

    return addIndices(img)
      .select(['NDVI', 'NDBI'])
      .set('year', y)
      .set('system:time_start', start.millis());
  })
);

var trendChart = ui.Chart.image.series({
  imageCollection: annualCollection,
  region: roi,
  reducer: ee.Reducer.mean(),
  scale: 30,
  xProperty: 'year'
}).setOptions({
  title: 'Annual Mean NDVI & NDBI in Alam Sutera (2018–2023)',
  hAxis: {title: 'Year', format: '####'},
  vAxis: {title: 'Index Value'},
  lineWidth: 2,
  pointSize: 5,
  series: {
    0: {color: '#c62828', labelInLegend: 'Mean NDBI'},
    1: {color: '#2e7d32', labelInLegend: 'Mean NDVI'}
  }
});

print(trendChart);