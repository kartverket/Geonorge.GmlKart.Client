import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { ZoomToExtent } from 'ol/control';
import { click } from 'ol/events/condition';
import { Select } from 'ol/interaction';
import { toggleFeatureInfo } from '@/store/slices/mapSlice';
import {
    addGenericLegendToFeatures,
    addGeometryInfo,
    highlightSelectedFeatures,
    toggleFeatures,
} from '@/utils/map/features';
import { debounce, getLayer } from '@/utils/map/helpers';
import { createGenericLegend } from '@/utils/map/legend';
import { createMap } from '@/utils/map/map';
import { addGenericStyling, updateFeatureZIndex } from '@/utils/map/styling';
import {
    FeatureContextMenu,
    FeatureInfo,
    GenericLegend,
    MapInfo,
    ValidationErrors,
} from '@/components/partials';
import './MapView.scss';

function MapView({ mapDocument }) {
    const [map, setMap] = useState(null);
    const [contextMenuData, setContextMenuData] = useState(null);
    const [features, setFeatures] = useState([]);
    const [selectedFeatures, setSelectedFeatures] = useState([]);
    const [genericLegend, setGenericLegend] = useState([]);
    const [symbols, setSymbols] = useState([]);
    const legend = useSelector((state) => state.map.legend);
    const sidebar = useSelector((state) => state.map.sidebar);
    const sidebarVisible = useRef(true);
    const dispatch = useDispatch();
    const mapElement = useRef();

    const selectFeature = useCallback(
        (features) => {
            addGeometryInfo(features);
            highlightSelectedFeatures(map, features);
            setSelectedFeatures([...features]);
            dispatch(toggleFeatureInfo({ expanded: true }));
        },
        [map, dispatch],
    );

    const addMapInteraction = useCallback(() => {
        const selectClick = new Select({
            condition: click,
            layers: (layer) => layer.get('id') === 'features',
            multi: true,
            hitTolerance: 5,
            style: null,
        });

        map.addInteraction(selectClick);

        selectClick.on('select', (event) => {
            const features = event.target.getFeatures();
            if (features.getLength() === 1) {
                selectFeature(features.getArray());
            } else if (features.getLength() > 1) {
                // originalEvent.offsetX/Y kan ikke brukes: i OpenLayers 10 er klikkhendelsen
                // en kopi som aldri sendes til et element, så verdiene er relative til vinduet
                const [left, top] = event.mapBrowserEvent.pixel;
                setContextMenuData({ left, top, features });
            }
        });
    }, [map, selectFeature]);

    const { onWindowResize } = useMemo(() => {
        const onWindowResize = debounce(() => {
            map.updateSize();
        }, 500);
        return { onWindowResize };
    }, [map]);

    useEffect(() => {
        async function create() {
            const olMap = await createMap(mapDocument);
            const vectorLayer = getLayer(olMap, 'features');
            const features = vectorLayer.getSource().getFeatures();
            const legend = await createGenericLegend(
                vectorLayer,
                olMap.getView().getProjection(),
            );
            addGenericStyling(features, legend);
            setGenericLegend(legend);
            setSymbols(legend);
            setMap(olMap);
            setFeatures(features);
        }

        if (mapDocument) {
            create();
        }
    }, [mapDocument]);

    useEffect(() => {
        if (!map) {
            return;
        }

        map.setTarget(mapElement.current);

        const vectorLayer = getLayer(map, 'features');
        const extent = vectorLayer.getSource().getExtent();
        const view = map.getView();
        view.fit(extent, map.getSize());
        view.setMinZoom(Math.floor(view.getZoom() - 2));
        view.setMaxZoom(18);

        map.addControl(new ZoomToExtent({ extent }));
        addMapInteraction();

        window.addEventListener('resize', onWindowResize);

        return () => {
            map.dispose();
            window.removeEventListener('resize', onWindowResize);
            setSelectedFeatures([]);
        };
    }, [map, selectFeature, addMapInteraction, onWindowResize]);

    useEffect(() => {
        if (features.length && genericLegend.length) {
            addGenericLegendToFeatures(features, genericLegend);
        }
    }, [features, genericLegend]);

    useEffect(() => {
        if (legend.name && map) {
            toggleFeatures(legend, map);
        }
    }, [legend, map]);

    useEffect(() => {
        if (map && sidebar.visible !== sidebarVisible.current) {
            map.updateSize();
            sidebarVisible.current = sidebar.visible;
        }
    }, [sidebar, map]);

    function handleLegendSorted(sortedLegend) {
        if (
            sortedLegend.every(
                (symbol, index) => symbol.name === genericLegend[index].name,
            )
        ) {
            return;
        }

        updateFeatureZIndex(map, sortedLegend);
        setGenericLegend(sortedLegend);
    }

    return (
        <div className={`content ${!sidebar.visible ? 'sidebar-hidden' : ''}`}>
            <div className="left-content">
                <MapInfo
                    mapDocument={mapDocument}
                    map={map}
                />
                <GenericLegend
                    legend={genericLegend}
                    onListSorted={handleLegendSorted}
                />
            </div>

            <div className="right-content">
                <div className="map-container">
                    <div
                        ref={mapElement}
                        className="map"
                    ></div>
                </div>

                <FeatureContextMenu
                    map={map}
                    data={contextMenuData}
                    symbols={symbols}
                    onFeatureSelect={selectFeature}
                />
                <FeatureInfo
                    map={map}
                    features={selectedFeatures}
                    symbols={symbols}
                />
                <ValidationErrors
                    map={map}
                    validationResult={mapDocument?.validationResult}
                    onMessageClick={selectFeature}
                />
            </div>
        </div>
    );
}

export default MapView;
