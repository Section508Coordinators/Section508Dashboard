"use strict";

var app = angular.module("trustedTesterApp", []);
var MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function createRowId() {
  return "row-" + Date.now() + "-" +
    Math.random().toString(16).slice(2);
}

function isPlaceholder(value) {
  return /^\[[\s\S]*\]$/.test(String(value || "").trim());
}

function isSafeImageDataUrl(value) {
  if (typeof value !== "string" || !value) {
    return false;
  }

  var match = value.match(
    /^data:(image\/(?:png|jpeg|jpg|gif|webp));base64,([A-Za-z0-9+/=\s]+)$/i
  );

  return !!match &&
    Math.floor(match[2].replace(/\s/g, "").length * 3 / 4) <=
      MAX_IMAGE_BYTES;
}

app.directive("onFileSelect", function() {
  return {
    restrict: "A",
    scope: {
      onFileSelect: "&"
    },
    link: function(scope, element) {
      element.on("change", function(event) {
        var file = (event.target || event.srcElement).files[0];

        if (!file) {
          return;
        }

        var reader = new FileReader();

        reader.onload = function(loadEvent) {
          scope.$evalAsync(function() {
            scope.onFileSelect({
              $fileContent: loadEvent.target.result
            });
          });
        };

        reader.onerror = function() {
          alert("Unable to read the selected file.");
        };

        reader.readAsText(file, "UTF-8");
        element.val(null);
      });
    }
  };
});

app.directive("imageFileChange", function() {
  return {
    restrict: "A",
    scope: {
      row: "=imageFileChange"
    },
    link: function(scope, element) {
      element.on("change", function(event) {
        var file = (event.target || event.srcElement).files[0];

        if (!file) {
          return;
        }

        var allowed = [
          "image/png",
          "image/jpeg",
          "image/gif",
          "image/webp"
        ];

        if (
          allowed.indexOf(file.type) < 0 ||
          file.size > MAX_IMAGE_BYTES
        ) {
          alert(
            "Select a PNG, JPEG, GIF, or WebP image no larger than 5 MB."
          );
          element.val(null);
          return;
        }

        var reader = new FileReader();

        reader.onload = function(loadEvent) {
          if (!isSafeImageDataUrl(loadEvent.target.result)) {
            alert("The image could not be validated.");
            return;
          }

          scope.$evalAsync(function() {
            scope.row.screenshot = loadEvent.target.result;
          });
        };

        reader.readAsDataURL(file);
        element.val(null);
      });
    }
  };
});

app.controller("TesterController", function($scope) {
  function metadata() {
    return {
      generalInformation: {
        trustedTesterInformation: {
          "Trusted tester first name": "",
          "trusted tester last name": "",
          "trusted tester email": "",
          "trusted tester test ID": "",
          "Company name": "",
          "Testing scope": ""
        },
        productInformation: {
          "Product name": "",
          "Product version": "",
          "Vendor/product owner": "",
          "Product type": "",
          "product location/url": "",
          "Product description": ""
        },
        testEnvironment: {
          "Browser compatibility view": "",
          "browser type": "",
          "corresponding browser version": "",
          "Operating system": "",
          "corresponding versions": ""
        }
      }
    };
  }

  function emptyImpact() {
    return {
      vision: { count: 0, failedIDs: [] },
      hearing: { count: 0, failedIDs: [] },
      cognitive: { count: 0, failedIDs: [] },
      photo: { count: 0, failedIDs: [] },
      mobility: { count: 0, failedIDs: [] }
    };
  }

  $scope.meta = metadata();
  $scope.testData = [];
  $scope.fileLoaded = false;
  $scope.filters = {
    testResult: "",
    conditionKeyword: ""
  };
  $scope.showOptionalColumns = false;
  $scope.sections = {
    actions: true,
    tester: false,
    product: false,
    results: false,
    impact: false
  };
  $scope.impactSummary = emptyImpact();
  $scope.hasFailures = false;
  $scope.hasWarning = false;
  $scope.lastSavedTime = "";

  $scope.toggle = function(section) {
    $scope.sections[section] = !$scope.sections[section];
  };

  $scope.key = function(event, section) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      $scope.toggle(section);
    }
  };

  $scope.showImageField = function(row) {
    return row &&
      (
        row["test result"] === "FAIL" ||
        row["test result"] === "NOT TESTED"
      );
  };

  $scope.canUseDNA = function(row) {
    var id = String(row.testID || "");

    return ["3.A", "5.E", "6.B"].indexOf(id) >= 0 ||
      ["11.A", "12.A", "12.B", "20.A"].indexOf(id) < 0;
  };

  $scope.canUsePassFail = function(row) {
    return ["3.A", "5.E", "6.B", "20.A"]
      .indexOf(String(row.testID || "")) < 0;
  };

  $scope.getFilteredRows = function() {
    var result = String($scope.filters.testResult || "").trim();
    var keyword = String($scope.filters.conditionKeyword || "")
      .trim()
      .toLowerCase();

    return $scope.testData.filter(function(row) {
      return (
        (!result || row["test result"] === result) &&
        (
          !keyword ||
          String(row["test condition"] || "")
            .toLowerCase()
            .indexOf(keyword) >= 0
        )
      );
    });
  };

  $scope.onResultChange = function(row) {
    row.draft = row["test result"] ? "True" : "False";

    if (row["test result"] !== "FAIL") {
      row["Remediation details"] = "";
    }

    if (!$scope.showImageField(row)) {
      row.screenshot = "";
    }

    $scope.evaluate();
  };

  $scope.evaluate = function() {
    var failures = [];
    var warning = false;

    $scope.testData.forEach(function(row) {
      var result = String(row["test result"] || "").trim();

      if (
        !result ||
        String(row.draft || "").toLowerCase() === "false"
      ) {
        warning = true;
      }

      if (!result) {
        row.draft = "False";
      }

      if (!$scope.showImageField(row)) {
        row.screenshot = "";
      }
    });

    $scope.getFilteredRows().forEach(function(row) {
      if (row["test result"] === "FAIL") {
        failures.push(row);
      }
    });

    $scope.hasWarning = warning;
    $scope.hasFailures = failures.length > 0;
    $scope.calculateImpact(failures);
  };

  $scope.$watchGroup(
    ["filters.testResult", "filters.conditionKeyword"],
    function() {
      if ($scope.testData.length) {
        $scope.evaluate();
      }
    }
  );

  $scope.clearScreenshot = function(row) {
    row.screenshot = "";
  };

  $scope.addChildIssue = function(parent) {
    var parentRow = parent;

    if (parent.isChild && parent.parentRowId) {
      parentRow = $scope.testData.filter(function(row) {
        return row._rowId === parent.parentRowId;
      })[0];
    }

    if (!parentRow) {
      return;
    }

    var index = $scope.testData.indexOf(parentRow) + 1;
    var count = 0;

    while (
      index < $scope.testData.length &&
      $scope.testData[index].isChild &&
      $scope.testData[index].parentRowId === parentRow._rowId
    ) {
      index++;
      count++;
    }

    $scope.testData.splice(index, 0, {
      _rowId: createRowId(),
      parentRowId: parentRow._rowId,
      isChild: true,
      "issue no": String(parentRow["issue no"]) + "." + (count + 1),
      testID: parentRow.testID,
      "test name": parentRow["test name"],
      "test condition": parentRow["test condition"],
      WCAGSC: parentRow.WCAGSC,
      "test result": "",
      comments: "",
      "browser type": "",
      location: "",
      screenshot: "",
      "Remediation details": "",
      "Global issue": "",
      draft: "False",
      "disability impact": angular.copy(
        parentRow["disability impact"] || []
      )
    });

    $scope.evaluate();
  };

  $scope.removeChildIssue = function(row) {
    var index = $scope.testData.indexOf(row);

    if (index >= 0 && row.isChild) {
      $scope.testData.splice(index, 1);
      $scope.evaluate();
    }
  };

  $scope.openImageWindow = function(imageData) {
    if (!isSafeImageDataUrl(imageData)) {
      alert("The selected screenshot is not valid.");
      return;
    }

    var viewer = window.open("", "_blank");

    if (!viewer) {
      alert("The screenshot window was blocked by the browser.");
      return;
    }

    viewer.document.write(
      "<!doctype html><html lang='en'><head>" +
      "<meta charset='UTF-8'><title>Screenshot Viewer</title>" +
      "<style>" +
      "body{margin:0;background:#1a202c;color:#fff;font:14px Arial;text-align:center}" +
      "button{margin:10px;padding:8px 12px;cursor:pointer}" +
      "img{max-width:none;transform-origin:center center}" +
      "</style></head><body>" +
      "<button id='out'>Zoom Out</button>" +
      "<button id='in'>Zoom In</button>" +
      "<button id='reset'>Reset Zoom</button>" +
      "<span id='status'></span><br>" +
      "<img id='image' alt='Section 508 screenshot'></body></html>"
    );

    viewer.document.close();

    var image = viewer.document.getElementById("image");
    var status = viewer.document.getElementById("status");
    var zoom = 1;

    image.src = imageData;

    function updateZoom() {
      image.style.transform = "scale(" + zoom + ")";
      status.textContent = " Zoom: " + Math.round(zoom * 100) + "%";
    }

    viewer.document.getElementById("out").onclick = function() {
      zoom = Math.max(.1, zoom - .1);
      updateZoom();
    };

    viewer.document.getElementById("in").onclick = function() {
      zoom = Math.min(5, zoom + .1);
      updateZoom();
    };

    viewer.document.getElementById("reset").onclick = function() {
      zoom = 1;
      updateZoom();
    };

    updateZoom();
    viewer.focus();
  };

  $scope.calculateImpact = function(rows) {
    $scope.impactSummary = emptyImpact();

    rows.forEach(function(row) {
      if (row["test result"] !== "FAIL") {
        return;
      }

      var id = String(row.testID || "");
      var impacts = Array.isArray(row["disability impact"])
        ? row["disability impact"]
        : [];

      function add(group) {
        if ($scope.impactSummary[group].failedIDs.indexOf(id) < 0) {
          $scope.impactSummary[group].failedIDs.push(id);
          $scope.impactSummary[group].count++;
        }
      }

      impacts.forEach(function(value) {
        var impact = String(value || "").toLowerCase();

        if (/without vision|limited vision|perception of color/.test(impact)) {
          add("vision");
        }

        if (/without hearing|limited hearing/.test(impact)) {
          add("hearing");
        }

        if (/language|cognitive|learning/.test(impact)) {
          add("cognitive");
        }

        if (/photosensitive|seizure/.test(impact)) {
          add("photo");
        }

        if (/manipulation/.test(impact)) {
          add("mobility");
        }
      });
    });
  };

  $scope.processImportedFile = function(data) {
    if (data.generalInformation) {
      $scope.meta.generalInformation =
        angular.copy(data.generalInformation);
    }

    $scope.testData = Array.isArray(data.evaluationResults)
      ? data.evaluationResults
      : (Array.isArray(data) ? data : []);

    if (!$scope.testData.length) {
      throw new Error("Error: Please select a valid data template.");
    }

    $scope.testData.forEach(function(row) {
      row._rowId = row._rowId || createRowId();

      if (String(row["issue no"] || "").indexOf(".") >= 0) {
        row.isChild = true;
      }

      if (
        row["test result"] === undefined ||
        row["test result"] === null ||
        isPlaceholder(row["test result"])
      ) {
        row["test result"] = "";
      }

      if (
        row["browser type"] === undefined ||
        isPlaceholder(row["browser type"])
      ) {
        row["browser type"] = "";
      }

      if (
        row["Global issue"] === undefined ||
        isPlaceholder(row["Global issue"])
      ) {
        row["Global issue"] = "";
      }

      if (
        row.draft === undefined ||
        isPlaceholder(row.draft)
      ) {
        row.draft = "False";
      }

      if (!Array.isArray(row["disability impact"])) {
        row["disability impact"] = [];
      }

      /*
       * Preserve valid data URL screenshots from imported JSON.
       */
      if (row.screenshot && !isSafeImageDataUrl(row.screenshot)) {
        row.screenshot = "";
      }
    });

    $scope.fileLoaded = true;
    $scope.sections.results = true;
    $scope.evaluate();
  };

  $scope.loadJson = function(content) {
    try {
      $scope.processImportedFile(
        JSON.parse(content.replace(/^\uFEFF/, "").trim())
      );
    } catch (error) {
      alert("Import failed.\n\n" + error.message);
    }
  };

  $scope.loadCsv = function(content) {
    try {
      var lines = content.split(/\r?\n/).filter(Boolean);
      var headers = lines.shift().split(",").map(function(value) {
        return value.replace(/^"|"$/g, "");
      });

      var rows = lines.map(function(line) {
        var cells = line.split(",");
        var row = {};

        headers.forEach(function(header, index) {
          row[header] = String(cells[index] || "")
            .replace(/^"|"$/g, "");
        });

        return row;
      });

      $scope.processImportedFile({
        evaluationResults: rows
      });
    } catch (error) {
      alert("CSV import failed.\n\n" + error.message);
    }
  };

  function validate() {
    var tester =
      $scope.meta.generalInformation.trustedTesterInformation;

    var product =
      $scope.meta.generalInformation.productInformation;

    var required = [
      tester["Trusted tester first name"],
      tester["trusted tester last name"],
      tester["trusted tester email"],
      tester["trusted tester test ID"],
      tester["Company name"],
      tester["Testing scope"],
      product["Product name"],
      product["Product version"]
    ];

    if (required.some(function(value) {
      return !value;
    })) {
      alert("Complete all required fields before exporting.");
      return false;
    }

    return true;
  }

  function download(content, filename, type) {
    var url = URL.createObjectURL(
      new Blob([content], { type: type })
    );

    var anchor = document.createElement("a");

    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(function() {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function csvValue(value) {
    if (value === null || value === undefined) {
      value = "";
    }

    if (Array.isArray(value)) {
      value = value.join("; ");
    }

    return "\"" + String(value).replace(/"/g, "\"\"") + "\"";
  }

  function reportText(value) {
    if (value === null || value === undefined) {
      return "";
    }

    var text = String(value).trim();

    if (
      !text ||
      isPlaceholder(text) ||
      text === "N/A" ||
      text === "NA" ||
      text === "Select"
    ) {
      return "";
    }

    return text;
  }

  function htmlEncode(value) {
    return reportText(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function impactGroups(row) {
    if (row["test result"] !== "FAIL") {
      return [];
    }

    var groups = [];

    Object.keys($scope.impactSummary).forEach(function(key) {
      if (
        $scope.impactSummary[key].failedIDs.indexOf(
          String(row.testID || "")
        ) >= 0
      ) {
        groups.push(key);
      }
    });

    return groups;
  }

  $scope.exportJson = function() {
    if (!validate()) {
      return;
    }

    var rows = $scope.testData.map(function(row) {
      var copy = angular.copy(row);

      copy["failed impact groups"] = impactGroups(row);

      delete copy._rowId;
      delete copy.parentRowId;
      delete copy.isChild;

      return copy;
    });

    download(
      JSON.stringify({
        generalInformation: $scope.meta.generalInformation,
        evaluationResults: rows,
        impactAnalysisSummary: $scope.impactSummary
      }, null, 2),
      "section-508-audit.json",
      "application/json;charset=utf-8"
    );

    $scope.lastSavedTime = new Date().toLocaleString();
  };

  $scope.exportCsv = function() {
    if (!validate()) {
      return;
    }

    var headers = [
      "issue no",
      "testID",
      "test name",
      "test condition",
      "test result",
      "comments",
      "browser type",
      "location",
      "screenshot",
      "WCAGSC",
      "Remediation details",
      "Global issue",
      "draft",
      "disability impact",
      "Failed Impact Groups"
    ];

    var output = [
      headers.map(csvValue).join(",")
    ];

    /*
     * Preserve every audit property, including base64 screenshot data.
     */
    $scope.testData.forEach(function(row) {
      output.push(headers.map(function(header) {
        if (header === "Failed Impact Groups") {
          return csvValue(impactGroups(row).join("; "));
        }

        return csvValue(row[header]);
      }).join(","));
    });

    download(
      output.join("\r\n"),
      "section-508-audit.csv",
      "text/csv;charset=utf-8"
    );

    $scope.lastSavedTime = new Date().toLocaleString();
  };

  $scope.exportHtml = function() {
    if (!validate()) {
      return;
    }

    /*
     * The HTML report uses current dashboard filters and includes
     * only final Draft=True rows.
     */
    var reportRows = $scope.getFilteredRows().filter(function(row) {
      return String(row.draft || "").toLowerCase() === "true";
    });

    if (!reportRows.length) {
      alert("No Draft=True rows match the selected filters.");
      return;
    }

    function reportField(label, value) {
      var text = reportText(value);

      if (!text) {
        return "";
      }

      return (
        "<div class=\"metadata-field\">" +
        "<strong>" + htmlEncode(label) + ":</strong> " +
        htmlEncode(text) +
        "</div>"
      );
    }

    function reportScreenshot(row) {
      if (!isSafeImageDataUrl(row.screenshot)) {
        return "";
      }

      var image = htmlEncode(row.screenshot);

      return (
        "<button type=\"button\" " +
        "class=\"report-image-button\" " +
        "data-image=\"" + image + "\" " +
        "aria-label=\"Open screenshot in a new tab\">" +
        "<img class=\"report-image\" " +
        "src=\"" + image + "\" " +
        "alt=\"Accessibility testing screenshot\">" +
        "</button>"
      );
    }

    /*
     * Disability Impact is intentionally excluded from the report table.
     * Remediation Details is always included.
     */
    var columns = [
      { key: "issue no", label: "Issue", always: true },
      { key: "testID", label: "Test ID", always: true },
      { key: "test name", label: "Test Name", always: true },
      { key: "test condition", label: "Test Condition", always: true },
      { key: "test result", label: "Test Result", always: true },
      { key: "comments", label: "Comments" },
      { key: "browser type", label: "Browser" },
      { key: "location", label: "Location" },
      { key: "screenshot", label: "Screenshot", image: true },
      { key: "WCAGSC", label: "WCAG SC" },
      {
        key: "Remediation details",
        label: "Remediation Details",
        always: true
      },
      { key: "Global issue", label: "Global Issue" }
    ].filter(function(column) {
      if (column.always) {
        return true;
      }

      if (column.image) {
        return reportRows.some(function(row) {
          return isSafeImageDataUrl(row.screenshot);
        });
      }

      return reportRows.some(function(row) {
        return reportText(row[column.key]) !== "";
      });
    });

    var tableHeaders = columns.map(function(column) {
      return "<th>" + htmlEncode(column.label) + "</th>";
    }).join("");

    var tableRows = reportRows.map(function(row) {
      var cells = columns.map(function(column) {
        if (column.image) {
          return "<td>" + reportScreenshot(row) + "</td>";
        }

        return "<td>" + htmlEncode(row[column.key]) + "</td>";
      }).join("");

      return (
        "<tr data-result=\"" +
        htmlEncode(row["test result"]) +
        "\">" +
        cells +
        "</tr>"
      );
    }).join("");

    var tester =
      $scope.meta.generalInformation.trustedTesterInformation;

    var product =
      $scope.meta.generalInformation.productInformation;

    var environment =
      $scope.meta.generalInformation.testEnvironment;

    var testerName = [
      reportText(tester["Trusted tester first name"]),
      reportText(tester["trusted tester last name"])
    ].filter(Boolean).join(" ");

    /*
     * Testing Scope and Product Description appear in full-width sections
     * so long text does not spill into adjacent fields.
     */
    var metadataHtml = [
      "<section class=\"metadata-section\">",
      "<h2>Trusted Tester Information</h2>",
      "<div class=\"metadata-grid\">",
      reportField("Tester Name", testerName),
      reportField("Tester Email", tester["trusted tester email"]),
      reportField(
        "Tester ID or Credentials",
        tester["trusted tester test ID"]
      ),
      reportField("Company", tester["Company name"]),
      "</div>",
      "<div class=\"metadata-full-width\">",
      reportField("Testing Scope", tester["Testing scope"]),
      "</div>",
      "</section>",

      "<section class=\"metadata-section\">",
      "<h2>Product Information</h2>",
      "<div class=\"metadata-grid\">",
      reportField("Product Name", product["Product name"]),
      reportField("Product Version", product["Product version"]),
      reportField(
        "Vendor or Product Owner",
        product["Vendor/product owner"]
      ),
      reportField("Product Type", product["Product type"]),
      reportField("Product Location", product["product location/url"]),
      "</div>",
      "<div class=\"metadata-full-width\">",
      reportField(
        "Product Description",
        product["Product description"]
      ),
      "</div>",
      "</section>",

      "<section class=\"metadata-section\">",
      "<h2>Testing Environment</h2>",
      "<div class=\"metadata-grid\">",
      reportField(
        "Browser Compatibility View",
        environment["Browser compatibility view"]
      ),
      reportField("Browser", environment["browser type"]),
      reportField(
        "Browser Version",
        environment["corresponding browser version"]
      ),
      reportField(
        "Operating System",
        environment["Operating system"]
      ),
      reportField(
        "Operating-System Version",
        environment["corresponding versions"]
      ),
      "</div>",
      "</section>"
    ].join("\n");

    var filterOptions = [
      "<option value=\"\">Show All Results</option>",
      "<option value=\"PASS\">PASS</option>",
      "<option value=\"FAIL\">FAIL</option>",
      "<option value=\"DNA\">DNA</option>",
      "<option value=\"NOT TESTED\">NOT TESTED</option>"
    ].join("");

    var warningHtml = $scope.hasWarning
      ? (
        "<div class=\"report-warning\" role=\"alert\">" +
        "<strong>Warning:</strong> One or more test results are not selected." +
        "</div>"
      )
      : "";

    function impactCard(key, title) {
      var group = $scope.impactSummary[key];

      if (!group.failedIDs.length) {
        return "";
      }

      return (
        "<article class=\"impact-card " + key + "\">" +
        "<div class=\"impact-count\">" + group.count + "</div>" +
        "<h3>" + htmlEncode(title) + "</h3>" +
        "<ul>" +
        group.failedIDs.map(function(id) {
          return "<li>Failed test: " + htmlEncode(id) + "</li>";
        }).join("") +
        "</ul>" +
        "</article>"
      );
    }

    var impactCards = [
      impactCard("vision", "Vision Group"),
      impactCard("hearing", "Hearing Group"),
      impactCard("cognitive", "Cognitive and Reading Group"),
      impactCard("photo", "Photosensitivity Group"),
      impactCard("mobility", "Mobility Group")
    ].filter(Boolean).join("");

    var impactHtml = impactCards
      ? (
        "<section class=\"report-impact\">" +
        "<h2>Impact Analysis Summary</h2>" +
        "<p>Only groups associated with failed test results are shown.</p>" +
        "<div class=\"impact-grid\">" +
        impactCards +
        "</div>" +
        "</section>"
      )
      : "";

    var closingScript = "<" + "/script>";

    var reportScript = [
      "<script>",
      "(function(){",
      "var filter=document.getElementById('report-result-filter');",
      "var rows=document.querySelectorAll('#results-table tbody tr');",

      "filter.addEventListener('change',function(){",
      "var selected=filter.value;",
      "rows.forEach(function(row){",
      "row.hidden=!!selected&&row.getAttribute('data-result')!==selected;",
      "});",
      "});",

      "document.querySelectorAll('.report-image-button').forEach(function(button){",
      "button.addEventListener('click',function(){",
      "var imageData=button.getAttribute('data-image');",
      "var win=window.open('','_blank');",
      "if(!win){alert('The image window was blocked by the browser.');return;}",

      "var html=[",
      "'<!doctype html><html lang=\"en\"><head><meta charset=\"UTF-8\">',",
      "'<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">',",
      "'<title>Screenshot Viewer</title>',",
      "'<style>',",
      "'html,body{width:100%;height:100%;margin:0;background:#1a202c;color:#fff;font-family:Arial,sans-serif}',",
      "'body{display:flex;flex-direction:column;overflow:hidden}',",
      "'.toolbar{display:flex;flex-wrap:wrap;gap:8px;padding:12px;background:#003366}',",
      "'.toolbar button{padding:8px 12px;color:#fff;background:#1a5c96;border:1px solid #fff;border-radius:4px;cursor:pointer}',",
      "'.viewer{display:flex;flex:1;align-items:center;justify-content:center;overflow:auto;padding:20px}',",
      "'.viewer img{max-width:none;transform-origin:center center;transition:transform .2s ease}',",
      "'</style></head><body>',",
      "'<div class=\"toolbar\">',",
      "'<button id=\"out\">Zoom Out</button>',",
      "'<button id=\"in\">Zoom In</button>',",
      "'<button id=\"reset\">Reset Zoom</button>',",
      "'<span id=\"status\"> Zoom: 100%</span>',",
      "'</div>',",
      "'<div class=\"viewer\"><img id=\"image\" alt=\"Full-size screenshot\"></div>',",
      "'</body></html>'",
      "].join('');",

      "win.document.open();",
      "win.document.write(html);",
      "win.document.close();",

      "var image=win.document.getElementById('image');",
      "var status=win.document.getElementById('status');",
      "var zoom=1;",
      "image.src=imageData;",

      "function update(){",
      "image.style.transform='scale('+zoom+')';",
      "status.textContent=' Zoom: '+Math.round(zoom*100)+'%';",
      "}",

      "win.document.getElementById('out').onclick=function(){zoom=Math.max(.1,zoom-.1);update();};",
      "win.document.getElementById('in').onclick=function(){zoom=Math.min(5,zoom+.1);update();};",
      "win.document.getElementById('reset').onclick=function(){zoom=1;update();};",

      "update();",
      "win.focus();",
      "});",
      "});",
      "}());",
      closingScript
    ].join("\n");

    var report = [
      "<!doctype html>",
      "<html lang=\"en\">",
      "<head>",
      "<meta charset=\"UTF-8\">",
      "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">",
      "<title>DHS Section 508 Summary Report</title>",
      "<style>",
      "body{font:14px Arial,sans-serif;padding:20px;background:#f4f7f6;color:#222;line-height:1.5}",
      "header{padding:20px;color:#fff;background:#003366;border-radius:6px}",
      "h1,h2,h3{overflow-wrap:anywhere}",
      "h2{color:#003366}",
      ".metadata-section,.report-impact,.box{margin:20px 0;padding:16px;background:#fff;border:1px solid #ccc;border-radius:6px}",
      ".metadata-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}",
      ".metadata-full-width{margin-top:14px;padding-top:12px;border-top:1px solid #ccc}",
      ".metadata-field{padding:5px 0;overflow-wrap:anywhere;word-break:break-word}",
      ".report-warning{margin:20px 0;padding:12px 16px;color:#765600;background:#fff3cd;border-left:5px solid #ffc107}",
      ".report-filter{margin:12px 0;padding:12px;background:#eef2f5;border:1px solid #ccc;border-radius:4px}",
      ".report-filter label{display:block;margin-bottom:5px;font-weight:bold}",
      ".report-filter select{min-width:230px;max-width:100%;padding:7px;font:inherit}",
      ".results{overflow-x:auto}",
      "table{width:100%;min-width:1200px;table-layout:fixed;border-collapse:collapse}",
      "th,td{padding:8px;border:1px solid #ccc;text-align:left;vertical-align:top;overflow-wrap:anywhere;word-break:break-word}",
      "th{background:#003366;color:#fff}",
      ".report-image-button{padding:0;border:0;background:transparent;cursor:pointer}",
      ".report-image-button:focus{outline:3px solid #ffbf47;outline-offset:3px}",
      ".report-image{max-width:110px;max-height:85px}",
      ".impact-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px}",
      ".impact-card{padding:14px;border:2px solid #ddd;background:#fff;overflow-wrap:anywhere;word-break:break-word}",
      ".impact-count{font-size:1.7rem;font-weight:bold}",
      "</style>",
      "</head>",
      "<body>",

      "<header>",
      "<h1>Section 508 Insight Report</h1>",
      "<p>Report compiled: " +
        htmlEncode(new Date().toLocaleString()) +
        "</p>",
      "</header>",

      warningHtml,
      metadataHtml,

      "<section class=\"box\">",
      "<h2>Section 508 Test Results</h2>",

      "<div class=\"report-filter\">",
      "<label for=\"report-result-filter\">Filter by Test Result</label>",
      "<select id=\"report-result-filter\">",
      filterOptions,
      "</select>",
      "</div>",

      "<div class=\"results\">",
      "<table id=\"results-table\">",
      "<thead><tr>" + tableHeaders + "</tr></thead>",
      "<tbody>" + tableRows + "</tbody>",
      "</table>",
      "</div>",
      "</section>",

      impactHtml,
      reportScript,

      "</body>",
      "</html>"
    ].join("\n");

    download(
      report,
      "section-508-summary-report.html",
      "text/html;charset=utf-8"
    );

    $scope.lastSavedTime = new Date().toLocaleString();
  };

  $scope.resetWorkspace = function() {
    if (!confirm("Are you sure? This will clear the active workspace.")) {
      return;
    }

    $scope.meta = metadata();
    $scope.testData = [];
    $scope.fileLoaded = false;
    $scope.filters = {
      testResult: "",
      conditionKeyword: ""
    };
    $scope.showOptionalColumns = false;
    $scope.impactSummary = emptyImpact();
    $scope.hasFailures = false;
    $scope.hasWarning = false;
    $scope.lastSavedTime = "";

    $scope.sections = {
      actions: true,
      tester: false,
      product: false,
      results: false,
      impact: false
    };
  };
});
