import { useState, useEffect } from "react";
import { getDocumentos } from "../../api/documentos.api.js";
import { sanitizeUrl } from "../../utils/sanitizeUrl.js";
import "../../styles/pages/DocumentacionPage.css";
import { fechaCorta } from "../../utils/fechas.js";
import PageBanner from "../../components/PageBanner";
import fondoBanner from "../../assets/banner_documentacion.png";
import AnimatedContent from "../../components/ui/AnimatedContent";
import PortalLoader from "../../components/ui/PortalLoader";
import { usePageMeta } from "../../hooks/usePageMeta.js";
import { CATEGORIAS_DOCUMENTOS } from "../../utils/categoriasDocumentos.js";

// Fecha de la última actualización como dd/mm/aaaa (el servidor la manda como texto ISO).
const fechaLegible = (valor) => fechaCorta(valor) || "—";


const DocumentacionPage = () => {
  usePageMeta("Documentación", "Guías, protocolos y documentos institucionales del Hospital Interdistrital Evita para descargar.");
  const [searchTerm, setSearchTerm] = useState("");
  const [activeCategory, setActiveCategory] = useState("TODOS");
  
  const [documentosData, setDocumentosData] = useState([]);
  const [loading, setLoading] = useState(true);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6; 

  // Las mismas categorías con las que el CMS carga los documentos (ver utils/categoriasDocumentos.js).
  const categorias = ["TODOS", ...CATEGORIAS_DOCUMENTOS.map((c) => c.toUpperCase())];

  useEffect(() => {
    const fetchDocumentosPublicos = async () => {
      setLoading(true);
      try {
        const data = await getDocumentos();
        
        const docsPublicados = data.filter(
          (doc) => (doc.status || "").toLowerCase() === "publicado"
        );
        setDocumentosData(docsPublicados);
      } catch (error) {
        console.error("Error al cargar documentos públicos:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDocumentosPublicos();
  }, []);

  const filteredDocs = documentosData.filter((doc) => {
    const tituloDoc = doc.title || "";
    const categoriaDoc = doc.category || "";

    const matchesSearch = tituloDoc.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory =
      activeCategory === "TODOS" ||
      categoriaDoc.toUpperCase() === activeCategory.toUpperCase();

    return matchesSearch && matchesCategory;
  });

  // Al cambiar la búsqueda o la categoría se vuelve a la primera página (en el mismo evento, sin un efecto aparte).
  const cambiarBusqueda = (texto) => {
    setSearchTerm(texto);
    setCurrentPage(1);
  };

  const cambiarCategoria = (categoria) => {
    setActiveCategory(categoria);
    setCurrentPage(1);
  };

  const totalPages = Math.ceil(filteredDocs.length / itemsPerPage);
  const indexOfLastItem = currentPage * itemsPerPage;
  const indexOfFirstItem = indexOfLastItem - itemsPerPage;
  const currentDocs = filteredDocs.slice(indexOfFirstItem, indexOfLastItem);

  const handleNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage((prev) => prev + 1);
      window.scrollTo({ top: 300, behavior: 'smooth' });
    }
  };

  const handlePrevPage = () => {
    if (currentPage > 1) {
      setCurrentPage((prev) => prev - 1);
      window.scrollTo({ top: 300, behavior: 'smooth' }); 
    }
  };

  const handleDownloadDirect = async (url, titulo, tipo) => {
    // Se descarga con la extensión real del archivo (un DOCX no puede bajarse como .pdf).
    const extension = String(tipo || "pdf").toLowerCase();
    if (!url) return; // sin archivo el botón está deshabilitado
    try {
      const response = await fetch(url);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.style.display = "none";
      a.href = blobUrl;
      a.download = `${titulo}.${extension}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(blobUrl);
      document.body.removeChild(a);
    } catch (error) {
      console.error("Error al descargar:", error);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${titulo}.${extension}`;
      a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const handleOpenDoc = (url) => {
    const cleanUrl = sanitizeUrl(url);
    if (cleanUrl) {
      window.open(cleanUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleRowClick = (url) => {
    if (typeof window !== "undefined" && window.innerWidth <= 992) {
      handleOpenDoc(url);
    }
  };

  const getCategoryColorClass = (categoria) => {
    if (!categoria) return "cat-default";
    const catLower = categoria.toLowerCase();
    if (catLower.includes("guía") || catLower.includes("guia")) return "cat-guia";
    if (catLower.includes("institucional")) return "cat-inst";
    if (catLower.includes("protocolo")) return "cat-prev";
    return "cat-default";
  };

  return (
    <main id="contenido" tabIndex={-1} className="documentacion-page">
      <PageBanner
        currentPage="documentación"
        title="REPOSITORIO DE DOCUMENTOS"
        subtitle="Accedé a manuales, guías e información oficial disponible para toda la comunidad."
        image={fondoBanner}
        marginBottom={0}
      />

      <div className="documentacion-container">
        
        <div className="doc-search-wrapper">
          <div className="doc-search-bar">
            <svg className="doc-search-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
            </svg>
            <input
              type="text"
              className="doc-search-input"
              aria-label="Buscar documento"
              placeholder="Buscar documento..."
              value={searchTerm}
              onChange={(e) => cambiarBusqueda(e.target.value)}
            />
            <div className="doc-search-spacer"></div>
          </div>
        </div>

        {/* Avisa al lector de pantalla cuántos documentos quedan al buscar o filtrar (WCAG 4.1.3). */}
        <p className="solo-lector" role="status" aria-live="polite">
          {loading ? "" : `${filteredDocs.length} ${filteredDocs.length === 1 ? "documento encontrado" : "documentos encontrados"}`}
        </p>

        <div className="doc-filters">
          {categorias.map((cat) => (
            <button type="button"
              key={cat}
              className={`filter-chip ${activeCategory === cat ? "active" : ""}`}
              onClick={() => cambiarCategoria(cat)}
            >
              <div className="chip-radio"></div>
              {cat}
            </button>
          ))}
        </div>

        <div className="w-full-anim-wrapper">
          <AnimatedContent distance={40} direction="vertical" delay={0.1}>
            <div className="doc-table-container">
              
              <div className="doc-table-header">
                <div className="header-col">TÍTULO DEL DOCUMENTO</div>
                <div className="header-col" style={{ justifyContent: "center" }}>CATEGORÍA</div>
                <div className="header-col">FECHA</div>
                <div className="header-col">TAMAÑO</div>
                <div className="header-col" style={{ justifyContent: "center" }}>ACCIONES</div>
              </div>

              <div className="doc-table-body">
                {loading ? (
                  <PortalLoader message="Cargando documentos institucionales..." />
                ) : currentDocs.length > 0 ? (
                  currentDocs.map((doc) => (
                    <div 
                      className="doc-row" 
                      key={doc.id}
                      onClick={() => handleRowClick(doc.fileUrl)}
                    >
                      <div className="col-titulo">
                        <div className="doc-file-icon-box" aria-hidden="true">
                          <svg className="doc-file-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                          </svg>
                        </div>
                        <div className="titulo-wrapper">
                          <span 
                            className="titulo-text"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenDoc(doc.fileUrl);
                            }}
                            role="button"
                            tabIndex={0}
                            title="Abrir y leer documento en nueva pestaña"
                            aria-label={`${doc.title} (se abre en una pestaña nueva)`}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                handleOpenDoc(doc.fileUrl);
                              }
                            }}
                          >
                            {doc.title}
                          </span>
                        </div>
                      </div>

                      <div className="col-data col-categoria-data" data-label="Categoría">
                        <div className="category-pill-wrapper" title={doc.category}>
                          <span className={`category-pill ${getCategoryColorClass(doc.category)}`}>
                            {doc.category}
                          </span>
                        </div>
                      </div>
                      
                      <div className="col-data date-text" data-label="Fecha">
                        {fechaLegible(doc.updatedAt)}
                      </div>
                      <div className="col-data" data-label="Tamaño">
                        {doc.fileSize || "—"}
                      </div>

                      <div className="col-acciones">
                        <button type="button"
                          className="btn-descargar-pill"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadDirect(sanitizeUrl(doc.fileUrl), doc.title, doc.fileType);
                          }}
                          disabled={!sanitizeUrl(doc.fileUrl)}
                          aria-label={`Descargar ${doc.title} (${doc.fileType || "PDF"})`}
                        >
                          <svg fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z" />
                          </svg>
                          {doc.fileType || "PDF"}
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <div style={{ padding: "40px", textAlign: "center", color: "#64748b", width: "100%" }}>
                    No hay documentos publicados en la categoría seleccionada.
                  </div>
                )}
              </div>

              <div className="doc-pagination-container">
                <button type="button" 
                  className="btn-paginacion-arrow" 
                  onClick={handlePrevPage} 
                  disabled={currentPage === 1 || totalPages === 0}
                  title="Página Anterior"
                >
                  &lt;
                </button>
                
                <span className="pagination-info">
                  Página {totalPages === 0 ? 0 : currentPage} de {totalPages}
                </span>

                <button type="button" 
                  className="btn-paginacion-arrow" 
                  onClick={handleNextPage} 
                  disabled={currentPage === totalPages || totalPages === 0}
                  title="Página Siguiente"
                >
                  &gt;
                </button>
              </div>
              
            </div>
          </AnimatedContent>
        </div>
      </div>
    </main>
  );
};

export default DocumentacionPage;