package com.musmike.familyheritage.person.repository;

import com.musmike.familyheritage.person.model.FamilyChild;
import com.musmike.familyheritage.person.model.Person;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FamilyChildRepository extends JpaRepository<FamilyChild, Long> {
    List<FamilyChild> findByChild(Person child);
}