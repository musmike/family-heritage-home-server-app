package com.musmike.familyheritage.event.repository;

import com.musmike.familyheritage.event.model.EventParticipant;
import com.musmike.familyheritage.person.model.Person;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface EventParticipantRepository extends JpaRepository<EventParticipant, Long> {
    List<EventParticipant> findByPerson(Person person);
}