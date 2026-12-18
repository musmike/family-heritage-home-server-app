package com.musmike.familyheritage.burial.repository;

import com.musmike.familyheritage.burial.model.Burial;
import com.musmike.familyheritage.burial.model.Grave;
import com.musmike.familyheritage.person.model.Person;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BurialRepository extends JpaRepository<Burial, Long> {
    List<Burial> findByPerson(Person person);
    List<Burial> findByGrave(Grave grave);
}
