package com.musmike.familyheritage.event.repository;

import com.musmike.familyheritage.event.model.EventTypeParticipantRole;
import com.musmike.familyheritage.common.model.UserCode;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface EventTypeParticipantRoleRepository extends JpaRepository<EventTypeParticipantRole, Long> {
    Optional<EventTypeParticipantRole> findByEventTypeAndParticipantRole(UserCode eventType, UserCode participantRole);
}