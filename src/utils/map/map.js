import axios from 'axios';
import { View } from 'ol';
import { defaults as defaultControls, FullScreen } from 'ol/control';
import GeoJSON from 'ol/format/GeoJSON';
import WMTSCapabilities from 'ol/format/WMTSCapabilities';
import {
    defaults as defaultInteractions,
    DragRotateAndZoom,
} from 'ol/interaction';
import { Vector as VectorLayer } from 'ol/layer';
import TileLayer from 'ol/layer/Tile';
import Map from 'ol/Map';
import VectorSource from 'ol/source/Vector';
import WMTS, { optionsFromCapabilities } from 'ol/source/WMTS';
import { addValidationResultToFeatures } from './features';
import { baseMap } from '@/config/baseMap.config';
import { baseMapEpsgCodes } from '@/config/epsg.config';

let wmtsOptions = null;

async function createFeaturesLayer(mapDocument) {
    const features = new GeoJSON().readFeatures(mapDocument.geoJson, {
        dataProjection: mapDocument.epsg.code2d,
        featureProjection: 'EPSG:3857',
    });

    const featuresLayer = new VectorLayer({
        source: new VectorSource({ features }),
        declutter: true,
    });
    featuresLayer.set('id', 'features');

    addValidationResultToFeatures(mapDocument, features);

    return featuresLayer;
}

function createSelectedFeaturesLayer() {
    const selectedFeaturesLayer = new VectorLayer({
        source: new VectorSource(),
        zIndex: 999,
        declutter: true,
    });
    selectedFeaturesLayer.set('id', 'selected-features');
    return selectedFeaturesLayer;
}

async function createTileLayer() {
    const tileLayer = await createTileLayerWMTS();
    if (tileLayer === null) {
        return null;
    }

    tileLayer.set('id', 'baseMap');

    return tileLayer;
}

async function getWMTSOptions() {
    if (wmtsOptions !== null) {
        return wmtsOptions;
    }

    let response;
    try {
        response = await axios.get(baseMap.wmtsCapabilitiesUrl);
    } catch {
        return null;
    }

    const capabilities = new WMTSCapabilities().read(response.data);
    wmtsOptions = optionsFromCapabilities(capabilities, {
        layer: baseMap.layer,
        matrixSet: 'EPSG:3857',
    });

    return wmtsOptions;
}

// eslint-disable-next-line
async function createTileLayerWMTS() {
    const options = await getWMTSOptions();
    if (options === null) {
        return null;
    }

    return new TileLayer({
        source: new WMTS(options),
        maxZoom: baseMap.maxZoom,
    });
}

export async function createMap(mapDocument) {
    if (!mapDocument) {
        return null;
    }

    const map = new Map({
        // OpenLayers 10 bruker ⛶ (U+26F6) som standard, som mangler i mange fonter
        controls: defaultControls().extend([
            new FullScreen({ label: '\u2922' }),
        ]),
        interactions: defaultInteractions().extend([new DragRotateAndZoom()]),
    });

    const epsgCode = mapDocument.epsg.code2d;

    // Objektene vises i EPSG:3857, men posisjoner i valideringsmeldinger (WKT)
    // er i filens koordinatsystem og må transformeres
    map.set('dataProjection', epsgCode);

    if (baseMapEpsgCodes.includes(epsgCode)) {
        // Kartet vises uten basiskart hvis WMTS-tjenesten ikke svarer
        const tileLayer = await createTileLayer();
        if (tileLayer !== null) {
            map.addLayer(tileLayer);
        }
    }

    map.addLayer(await createFeaturesLayer(mapDocument));
    map.addLayer(createSelectedFeaturesLayer());

    map.setView(
        new View({
            padding: [25, 25, 25, 25],
            projection: 'EPSG:3857',
        }),
    );

    return map;
}
