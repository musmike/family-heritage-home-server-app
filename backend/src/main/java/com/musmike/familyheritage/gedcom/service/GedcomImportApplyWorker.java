package com.musmike.familyheritage.gedcom.service;

import com.musmike.familyheritage.gedcom.dto.AbsentPersonDecisionDto;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
@Slf4j
public class GedcomImportApplyWorker {
    private final GedcomImportSessionService sessionService;
    private final GedcomImportProgressService progressService;

    @Async("gedcomImportExecutor")
    public void apply(Long sessionId, List<AbsentPersonDecisionDto> decisions) {
        progressService.update(sessionId, "RUNNING", 1, "Rozpoczynanie zapisu", null);
        try {
            sessionService.applySession(sessionId, decisions,
                    (progress, message) -> progressService.update(sessionId, "RUNNING", progress, message, null));
            progressService.update(sessionId, "COMPLETED", 100, "Import zapisany", null);
        } catch (Exception exception) {
            log.error("GEDCOM import apply failed for session {}", sessionId, exception);
            String message = exception.getMessage() == null ? "Nie udało się zapisać importu" : exception.getMessage();
            progressService.update(sessionId, "FAILED", 0, "Zapis nie powiódł się", message);
        }
    }
}
